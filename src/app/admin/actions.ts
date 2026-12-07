"use server";

import { and, asc, eq, inArray, lte, notInArray, sql } from "drizzle-orm";
import { revalidatePath, updateTag } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/db";
import {
  adminAudit,
  categories,
  newsletter,
  orderItems,
  orders,
  products,
  productVariants,
} from "@/db/schema";
import {
  checkPassword,
  clearAdminCookie,
  isAdminConfigured,
  requireAdmin,
  revokeCurrentAdminSession,
  setAdminCookie,
} from "@/lib/admin-auth";
import {
  batchInventorySchema,
  categoryPayloadSchema,
  computeTotalStockFromVariants,
  orderNotesSchema,
  productPayloadSchema,
  quickProductUpdateSchema,
  reconcileVariantsForSizes,
  slugify,
} from "@/lib/admin-validation";
import { ORDER_STATUSES, ORDER_TRANSITIONS } from "@/lib/format";
import { checkRateLimit, getClientIpFromHeaders } from "@/lib/rate-limit";

export type ActionState = {
  ok: boolean;
  message?: string;
  error?: string;
  fieldErrors?: Record<string, string>;
};

const statusSchema = z.object({
  id: z.coerce.number().int().positive(),
  status: z.enum(ORDER_STATUSES),
});

const stockSchema = z.object({
  id: z.coerce.number().int().positive(),
  stock: z.coerce.number().int().min(0).max(1_000_000),
});

const variantStockSchema = z.object({
  productId: z.coerce.number().int().positive(),
  size: z.string().trim().min(1).max(10),
  stock: z.coerce.number().int().min(0).max(1_000_000),
});

const positiveIdSchema = z.coerce.number().int().positive();

type AuditEntry = {
  action: string;
  entityType: string;
  entityId: number;
  before: Record<string, unknown>;
  after: Record<string, unknown>;
};

class InvalidTransitionError extends Error {}
class DomainActionError extends Error {}

function revalidateStorefrontAndAdmin() {
  updateTag("catalog");
  updateTag("catalog-products");
  updateTag("catalog-categories");
  revalidatePath("/admin", "layout");
  revalidatePath("/tienda");
  revalidatePath("/");
  revalidatePath("/producto", "layout");
  revalidatePath("/sitemap.xml");
}

function mapZodIssues(error: z.ZodError): { message: string; fieldErrors: Record<string, string> } {
  const fieldErrors: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path[0] ? String(issue.path[0]) : "_form";
    if (!fieldErrors[key]) {
      fieldErrors[key] = issue.message;
    }
  }
  return {
    message: error.issues[0]?.message ?? "Revisa los datos ingresados.",
    fieldErrors,
  };
}

/** La auditoría es best-effort: una base anterior sin `admin_audit` no debe revertir el cambio. */
async function writeAdminAudit(entry: AuditEntry): Promise<void> {
  if (!db) return;
  try {
    await db.insert(adminAudit).values({ actor: "admin", ...entry });
  } catch (err) {
    console.error("admin audit write failed", err);
  }
}

export async function loginAction(formData: FormData) {
  if (!isAdminConfigured()) redirect("/admin/login?error=config");

  const hdrs = await headers();
  const ip = getClientIpFromHeaders(hdrs);
  if (!ip) redirect("/admin/login?error=proxy_ip");
  const rateLimit = await checkRateLimit(`admin-login:${ip}`, 8, 1000 * 60 * 10);
  if (rateLimit === "unavailable") redirect("/admin/login?error=rate_unavailable");
  if (rateLimit === "limited") {
    redirect("/admin/login?error=rate");
  }

  const raw = formData.get("password");
  if (typeof raw !== "string" || raw.length === 0 || raw.length > 200) {
    redirect("/admin/login?error=1");
  }
  if (!checkPassword(raw)) redirect("/admin/login?error=1");

  await setAdminCookie();
  redirect("/admin");
}

export async function logoutAction() {
  await revokeCurrentAdminSession();
  await clearAdminCookie();
  redirect("/admin/login");
}

export async function updateOrderStatus(formData: FormData) {
  await requireAdmin();
  if (!db) return;

  const parsed = statusSchema.safeParse({
    id: formData.get("id"),
    status: formData.get("status"),
  });
  if (!parsed.success) redirect("/admin?error=invalid_input");

  let errorCode: string | null = null;
  try {
    let releasedStock = false;
    let audit: AuditEntry | null = null;
    await db.transaction(async (tx) => {
      const [current] = await tx
        .select({
          id: orders.id,
          status: orders.status,
          reservationExpiresAt: orders.reservationExpiresAt,
        })
        .from(orders)
        .where(eq(orders.id, parsed.data.id))
        .for("update");
      if (!current || current.status === parsed.data.status) return;

      const currentStatus = ORDER_STATUSES.find((status) => status === current.status);
      if (!currentStatus || !ORDER_TRANSITIONS[currentStatus].includes(parsed.data.status)) {
        throw new InvalidTransitionError("Transición de estado no permitida");
      }

      // Pedidos históricos sin reserva no descontaron stock: no deben reponerlo.
      if (
        (parsed.data.status === "cancelado" || parsed.data.status === "devuelto") &&
        current.reservationExpiresAt
      ) {
        const lines = await tx
          .select({
            productId: orderItems.productId,
            size: orderItems.size,
            quantity: orderItems.quantity,
          })
          .from(orderItems)
          .where(eq(orderItems.orderId, current.id));

        const unitsByProduct = new Map<number, number>();
        const unitsByVariant = new Map<string, { productId: number; size: string; quantity: number }>();

        for (const line of lines) {
          if (line.productId === null) continue;
          unitsByProduct.set(
            line.productId,
            (unitsByProduct.get(line.productId) ?? 0) + line.quantity,
          );
          const vKey = `${line.productId}::${line.size}`;
          const prev = unitsByVariant.get(vKey);
          unitsByVariant.set(vKey, {
            productId: line.productId,
            size: line.size,
            quantity: (prev?.quantity ?? 0) + line.quantity,
          });
        }

        // Bloquea productos antes que variantes, igual que POST /api/orders,
        // para no invertir el orden de locks y provocar un deadlock.
        const sortedUpdates = [...unitsByProduct.entries()].sort((a, b) => a[0] - b[0]);
        for (const [productId, quantity] of sortedUpdates) {
          await tx
            .update(products)
            .set({ stock: sql`${products.stock} + ${quantity}` })
            .where(eq(products.id, productId));
        }

        const sortedVariants = [...unitsByVariant.values()].sort(
          (a, b) => a.productId - b.productId || a.size.localeCompare(b.size),
        );
        for (const v of sortedVariants) {
          await tx
            .update(productVariants)
            .set({ stock: sql`${productVariants.stock} + ${v.quantity}` })
            .where(and(eq(productVariants.productId, v.productId), eq(productVariants.size, v.size)));
        }
        releasedStock = sortedUpdates.length > 0;
      }

      await tx.update(orders).set({ status: parsed.data.status }).where(eq(orders.id, current.id));
      audit = {
        action: "update_order_status",
        entityType: "order",
        entityId: current.id,
        before: {
          status: current.status,
          reserved: current.reservationExpiresAt !== null,
        },
        after: { status: parsed.data.status, stockReleased: releasedStock },
      };
    });

    if (audit) await writeAdminAudit(audit);
    revalidatePath("/admin", "layout");
    if (releasedStock) {
      revalidateStorefrontAndAdmin();
    }
  } catch (err) {
    console.error("updateOrderStatus error", err);
    errorCode = err instanceof InvalidTransitionError ? "invalid_transition" : "save_failed";
  }
  if (errorCode) redirect(`/admin?error=${errorCode}`);
}

export async function updateOrderNotesAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  await requireAdmin();
  if (!db) return { ok: false, error: "Base de datos no configurada." };

  const parsed = orderNotesSchema.safeParse({
    id: formData.get("id"),
    notes: formData.get("notes") ?? "",
  });
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Nota no válida." };
  }

  try {
    let audit: AuditEntry | null = null;
    await db.transaction(async (tx) => {
      const [current] = await tx
        .select({ id: orders.id, notes: orders.notes })
        .from(orders)
        .where(eq(orders.id, parsed.data.id))
        .for("update");
      if (!current) throw new DomainActionError("Pedido no encontrado.");

      await tx.update(orders).set({ notes: parsed.data.notes }).where(eq(orders.id, current.id));
      audit = {
        action: "update_order_notes",
        entityType: "order",
        entityId: current.id,
        before: { notes: current.notes },
        after: { notes: parsed.data.notes },
      };
    });

    if (audit) await writeAdminAudit(audit);
    revalidatePath("/admin", "layout");
    return { ok: true, message: "Nota guardada." };
  } catch (err) {
    console.error("updateOrderNotesAction error", err);
    return {
      ok: false,
      error: err instanceof DomainActionError ? err.message : "No se pudo guardar la nota.",
    };
  }
}

export async function extendOrderReservationAction(formData: FormData) {
  await requireAdmin();
  if (!db) return;

  const idParsed = positiveIdSchema.safeParse(formData.get("id"));
  if (!idParsed.success) redirect("/admin?error=invalid_input");

  let errorCode: string | null = null;
  try {
    let audit: AuditEntry | null = null;
    await db.transaction(async (tx) => {
      const [current] = await tx
        .select({
          id: orders.id,
          status: orders.status,
          reservationExpiresAt: orders.reservationExpiresAt,
        })
        .from(orders)
        .where(eq(orders.id, idParsed.data))
        .for("update");
      if (!current) throw new DomainActionError("Pedido no encontrado");
      if (current.status !== "pendiente" && current.status !== "whatsapp") {
        throw new InvalidTransitionError("Solo pedidos abiertos tienen reserva activa");
      }

      const baseMs = Math.max(Date.now(), current.reservationExpiresAt?.getTime() ?? 0);
      const nextExpiry = new Date(baseMs + 24 * 60 * 60 * 1000);

      await tx
        .update(orders)
        .set({ reservationExpiresAt: nextExpiry })
        .where(eq(orders.id, current.id));

      audit = {
        action: "extend_order_reservation",
        entityType: "order",
        entityId: current.id,
        before: { reservationExpiresAt: current.reservationExpiresAt?.toISOString() ?? null },
        after: { reservationExpiresAt: nextExpiry.toISOString() },
      };
    });

    if (audit) await writeAdminAudit(audit);
    revalidatePath("/admin", "layout");
  } catch (err) {
    console.error("extendOrderReservationAction error", err);
    errorCode = err instanceof InvalidTransitionError ? "invalid_transition" : "save_failed";
  }
  if (errorCode) redirect(`/admin?error=${errorCode}`);
  redirect("/admin?ok=reservation_extended");
}

export async function expireStaleReservationsAction() {
  await requireAdmin();
  if (!db) return;

  let expiredCount = 0;
  let releasedUnits = 0;

  try {
    const result = await db.transaction(async (tx) => {
      const staleOrders = await tx
        .select({ id: orders.id })
        .from(orders)
        .where(
          and(
            inArray(orders.status, ["pendiente", "whatsapp"]),
            lte(orders.reservationExpiresAt, sql`now()`),
          ),
        )
        .orderBy(asc(orders.reservationExpiresAt), asc(orders.id))
        .limit(100)
        .for("update", { skipLocked: true });

      if (staleOrders.length === 0) return { expired: 0, units: 0 };

      const ids = staleOrders.map((o) => o.id);
      const lines = await tx
        .select({
          productId: orderItems.productId,
          size: orderItems.size,
          quantity: orderItems.quantity,
        })
        .from(orderItems)
        .where(inArray(orderItems.orderId, ids));

      const unitsByProduct = new Map<number, number>();
      const unitsByVariant = new Map<string, { productId: number; size: string; quantity: number }>();

      for (const line of lines) {
        if (line.productId === null) continue;
        unitsByProduct.set(
          line.productId,
          (unitsByProduct.get(line.productId) ?? 0) + line.quantity,
        );
        const key = `${line.productId}::${line.size}`;
        const prev = unitsByVariant.get(key);
        unitsByVariant.set(key, {
          productId: line.productId,
          size: line.size,
          quantity: (prev?.quantity ?? 0) + line.quantity,
        });
      }

      // Bloquea productos antes que variantes, igual que POST /api/orders.
      const sortedProducts = [...unitsByProduct.entries()].sort((a, b) => a[0] - b[0]);
      for (const [productId, quantity] of sortedProducts) {
        await tx
          .update(products)
          .set({ stock: sql`${products.stock} + ${quantity}` })
          .where(eq(products.id, productId));
      }

      for (const v of [...unitsByVariant.values()].sort(
        (a, b) => a.productId - b.productId || a.size.localeCompare(b.size),
      )) {
        await tx
          .update(productVariants)
          .set({ stock: sql`${productVariants.stock} + ${v.quantity}` })
          .where(and(eq(productVariants.productId, v.productId), eq(productVariants.size, v.size)));
      }

      await tx
        .update(orders)
        .set({ status: "cancelado" })
        .where(
          and(
            inArray(orders.id, ids),
            inArray(orders.status, ["pendiente", "whatsapp"]),
            lte(orders.reservationExpiresAt, sql`now()`),
          ),
        );

      return {
        expired: staleOrders.length,
        units: sortedProducts.reduce((sum, [, qty]) => sum + qty, 0),
      };
    });

    expiredCount = result.expired;
    releasedUnits = result.units;

    if (expiredCount > 0) {
      await writeAdminAudit({
        action: "expire_stale_orders",
        entityType: "order",
        entityId: 0,
        before: { expiredCandidates: expiredCount },
        after: { expired: expiredCount, releasedUnits },
      });
      revalidateStorefrontAndAdmin();
    }
  } catch (err) {
    console.error("expireStaleReservationsAction error", err);
    redirect("/admin?error=save_failed");
  }

  redirect(`/admin?ok=expired_${expiredCount}_${releasedUnits}`);
}

export async function updateProductStock(formData: FormData) {
  await requireAdmin();
  if (!db) return;

  const rawStock = formData.get("stock");
  if (typeof rawStock !== "string" || rawStock.trim() === "") redirect("/admin?error=invalid_input");

  const parsed = stockSchema.safeParse({
    id: formData.get("id"),
    stock: rawStock,
  });
  if (!parsed.success) redirect("/admin?error=invalid_input");

  let errorCode: string | null = null;
  try {
    let audit: AuditEntry | null = null;
    await db.transaction(async (tx) => {
      const [current] = await tx
        .select({ stock: products.stock })
        .from(products)
        .where(eq(products.id, parsed.data.id))
        .for("update");
      if (!current || current.stock === parsed.data.stock) return;

      await tx
        .update(products)
        .set({ stock: parsed.data.stock })
        .where(eq(products.id, parsed.data.id));
      audit = {
        action: "update_product_stock",
        entityType: "product",
        entityId: parsed.data.id,
        before: { stock: current.stock },
        after: { stock: parsed.data.stock },
      };
    });
    if (audit) await writeAdminAudit(audit);
    revalidateStorefrontAndAdmin();
  } catch (err) {
    console.error("updateProductStock error", err);
    errorCode = "save_failed";
  }
  if (errorCode) redirect(`/admin?error=${errorCode}`);
}

export async function updateVariantStock(formData: FormData) {
  await requireAdmin();
  if (!db) return;

  const rawStock = formData.get("stock");
  if (typeof rawStock !== "string" || rawStock.trim() === "") redirect("/admin?error=invalid_input");

  const parsed = variantStockSchema.safeParse({
    productId: formData.get("productId"),
    size: formData.get("size"),
    stock: rawStock,
  });
  if (!parsed.success) redirect("/admin?error=invalid_input");

  let errorCode: string | null = null;
  try {
    let audit: AuditEntry | null = null;
    await db.transaction(async (tx) => {
      const [productRow] = await tx
        .select({ id: products.id, sizes: products.sizes, stock: products.stock })
        .from(products)
        .where(eq(products.id, parsed.data.productId))
        .for("update");
      if (!productRow || !productRow.sizes.includes(parsed.data.size)) {
        throw new Error("Talla o producto no válido");
      }

      const existingVariants = await tx
        .select()
        .from(productVariants)
        .where(eq(productVariants.productId, productRow.id))
        .orderBy(asc(productVariants.id))
        .for("update");

      const currentVariant = existingVariants.find((v) => v.size === parsed.data.size);
      const beforeStock = currentVariant?.stock ?? 0;

      if (currentVariant) {
        await tx
          .update(productVariants)
          .set({ stock: parsed.data.stock })
          .where(eq(productVariants.id, currentVariant.id));
      } else {
        await tx.insert(productVariants).values({
          productId: productRow.id,
          size: parsed.data.size,
          stock: parsed.data.stock,
        });
      }

      const nextTotalStock = existingVariants
        .filter((v) => v.size !== parsed.data.size)
        .reduce((sum, v) => sum + v.stock, parsed.data.stock);

      await tx
        .update(products)
        .set({ stock: nextTotalStock })
        .where(eq(products.id, productRow.id));

      audit = {
        action: "update_variant_stock",
        entityType: "product_variant",
        entityId: productRow.id,
        before: { size: parsed.data.size, stock: beforeStock, totalStock: productRow.stock },
        after: { size: parsed.data.size, stock: parsed.data.stock, totalStock: nextTotalStock },
      };
    });

    if (audit) await writeAdminAudit(audit);
    revalidateStorefrontAndAdmin();
  } catch (err) {
    console.error("updateVariantStock error", err);
    errorCode = "save_failed";
  }
  if (errorCode) redirect(`/admin?error=${errorCode}`);
}

export async function updateProductInventoryAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  await requireAdmin();
  if (!db) return { ok: false, error: "Base de datos no configurada." };

  let rawVariants: unknown = [];
  const variantsJson = formData.get("variants");
  if (typeof variantsJson === "string" && variantsJson.trim()) {
    try {
      rawVariants = JSON.parse(variantsJson);
    } catch {
      return { ok: false, error: "Formato de cantidades inválido." };
    }
  }

  const parsed = batchInventorySchema.safeParse({
    productId: formData.get("productId"),
    variants: rawVariants,
    fallbackStock: formData.get("fallbackStock") ?? undefined,
  });
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Cantidades no válidas." };
  }

  try {
    let audit: AuditEntry | null = null;
    let totalStock = 0;
    await db.transaction(async (tx) => {
      const [productRow] = await tx
        .select({ id: products.id, sizes: products.sizes, stock: products.stock })
        .from(products)
        .where(eq(products.id, parsed.data.productId))
        .for("update");
      if (!productRow) throw new DomainActionError("Prenda no encontrada.");

      const existingVariants = await tx
        .select({ size: productVariants.size, stock: productVariants.stock })
        .from(productVariants)
        .where(eq(productVariants.productId, productRow.id))
        .orderBy(asc(productVariants.id))
        .for("update");

      if (productRow.sizes.length === 0) {
        totalStock = parsed.data.fallbackStock ?? productRow.stock;
        await tx
          .update(products)
          .set({ stock: totalStock })
          .where(eq(products.id, productRow.id));
        audit = {
          action: "update_product_inventory",
          entityType: "product",
          entityId: productRow.id,
          before: { stock: productRow.stock },
          after: { stock: totalStock },
        };
        return;
      }

      const reconciled = reconcileVariantsForSizes(
        productRow.sizes,
        parsed.data.variants,
        existingVariants,
      );
      totalStock = computeTotalStockFromVariants(reconciled);

      await tx
        .delete(productVariants)
        .where(
          and(
            eq(productVariants.productId, productRow.id),
            notInArray(productVariants.size, productRow.sizes),
          ),
        );

      for (const variant of reconciled) {
        await tx
          .insert(productVariants)
          .values({
            productId: productRow.id,
            size: variant.size,
            stock: variant.stock,
          })
          .onConflictDoUpdate({
            target: [productVariants.productId, productVariants.size],
            set: { stock: variant.stock },
          });
      }

      await tx
        .update(products)
        .set({ stock: totalStock })
        .where(eq(products.id, productRow.id));

      audit = {
        action: "update_product_inventory",
        entityType: "product_variant",
        entityId: productRow.id,
        before: { stock: productRow.stock, variants: existingVariants },
        after: { stock: totalStock, variants: reconciled },
      };
    });

    if (audit) await writeAdminAudit(audit);
    revalidateStorefrontAndAdmin();
    return { ok: true, message: `Stock guardado (${totalStock} uds)` };
  } catch (err) {
    console.error("updateProductInventoryAction error", err);
    return {
      ok: false,
      error: err instanceof DomainActionError ? err.message : "No se pudo guardar el stock.",
    };
  }
}

export async function quickUpdateProductAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  await requireAdmin();
  if (!db) return { ok: false, error: "Base de datos no configurada." };

  const parsed = quickProductUpdateSchema.safeParse({
    productId: formData.get("productId"),
    price: formData.get("price"),
    compareAtPrice: formData.get("compareAtPrice") ?? "",
    featured: formData.get("featured") === "on",
    isNew: formData.get("isNew") === "on",
  });
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Datos no válidos." };
  }

  try {
    let audit: AuditEntry | null = null;
    await db.transaction(async (tx) => {
      const [current] = await tx
        .select({
          id: products.id,
          price: products.price,
          compareAtPrice: products.compareAtPrice,
          featured: products.featured,
          isNew: products.isNew,
        })
        .from(products)
        .where(eq(products.id, parsed.data.productId))
        .for("update");
      if (!current) throw new DomainActionError("Prenda no encontrada.");

      await tx
        .update(products)
        .set({
          price: parsed.data.price,
          compareAtPrice: parsed.data.compareAtPrice,
          featured: parsed.data.featured,
          isNew: parsed.data.isNew,
        })
        .where(eq(products.id, current.id));

      audit = {
        action: "quick_update_product",
        entityType: "product",
        entityId: current.id,
        before: {
          price: current.price,
          compareAtPrice: current.compareAtPrice,
          featured: current.featured,
          isNew: current.isNew,
        },
        after: {
          price: parsed.data.price,
          compareAtPrice: parsed.data.compareAtPrice,
          featured: parsed.data.featured,
          isNew: parsed.data.isNew,
        },
      };
    });

    if (audit) await writeAdminAudit(audit);
    revalidateStorefrontAndAdmin();
    return { ok: true, message: "Precio y etiquetas actualizados." };
  } catch (err) {
    console.error("quickUpdateProductAction error", err);
    return {
      ok: false,
      error: err instanceof DomainActionError ? err.message : "No se pudieron guardar los cambios.",
    };
  }
}

export async function saveProductAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  await requireAdmin();
  if (!db) return { ok: false, error: "Base de datos no configurada." };

  const rawId = formData.get("id");
  const isUpdate = typeof rawId === "string" && rawId.trim() !== "";
  let productId = 0;
  if (isUpdate) {
    const idCheck = positiveIdSchema.safeParse(rawId);
    if (!idCheck.success) return { ok: false, error: "Identificador de prenda inválido." };
    productId = idCheck.data;
  }

  const rawPayload = formData.get("payload");
  if (typeof rawPayload !== "string") {
    return { ok: false, error: "Faltan datos de la prenda." };
  }
  let jsonInput: unknown;
  try {
    jsonInput = JSON.parse(rawPayload);
  } catch {
    return { ok: false, error: "Formato de formulario inválido." };
  }

  if (jsonInput && typeof jsonInput === "object" && !Array.isArray(jsonInput)) {
    const obj = jsonInput as Record<string, unknown>;
    if ((!obj.slug || String(obj.slug).trim() === "") && typeof obj.name === "string") {
      obj.slug = slugify(obj.name);
    }
  }

  const parsed = productPayloadSchema.safeParse(jsonInput);
  if (!parsed.success) {
    const mapped = mapZodIssues(parsed.error);
    return { ok: false, error: mapped.message, fieldErrors: mapped.fieldErrors };
  }

  const data = parsed.data;
  const uniqueImages = [...new Set(data.images)];
  const reconciledVariants = reconcileVariantsForSizes(data.sizes, data.variants);
  const normalizedSizes = reconciledVariants.map((v) => v.size);
  const totalStock = computeTotalStockFromVariants(reconciledVariants);

  let createdId: number | null = null;
  try {
    let audit: AuditEntry | null = null;
    await db.transaction(async (tx) => {
      const [categoryRow] = await tx
        .select({ id: categories.id })
        .from(categories)
        .where(eq(categories.id, data.categoryId))
        .limit(1);
      if (!categoryRow) {
        throw new DomainActionError("La categoría seleccionada no existe.");
      }

      if (isUpdate) {
        const [existing] = await tx
          .select()
          .from(products)
          .where(eq(products.id, productId))
          .for("update");
        if (!existing) throw new DomainActionError("La prenda no existe.");

        const prevVariants = await tx
          .select({ size: productVariants.size, stock: productVariants.stock })
          .from(productVariants)
          .where(eq(productVariants.productId, productId))
          .for("update");

        const removedSizes = existing.sizes.filter((s) => !normalizedSizes.includes(s));
        if (removedSizes.length > 0) {
          const openWithRemovedSize = await tx
            .select({ size: orderItems.size })
            .from(orderItems)
            .innerJoin(orders, eq(orderItems.orderId, orders.id))
            .where(
              and(
                eq(orderItems.productId, productId),
                inArray(orderItems.size, removedSizes),
                inArray(orders.status, ["pendiente", "whatsapp"]),
              ),
            )
            .limit(1);
          if (openWithRemovedSize.length > 0) {
            throw new DomainActionError(
              `No puedes quitar la talla ${openWithRemovedSize[0].size} porque tiene pedidos abiertos en curso.`,
            );
          }
        }

        await tx
          .update(products)
          .set({
            slug: data.slug,
            name: data.name,
            description: data.description,
            details: data.details,
            price: data.price,
            compareAtPrice: data.compareAtPrice,
            categoryId: data.categoryId,
            gender: data.gender,
            images: uniqueImages,
            sizes: normalizedSizes,
            colors: data.colors,
            stock: totalStock,
            featured: data.featured,
            isNew: data.isNew,
          })
          .where(eq(products.id, productId));

        await tx
          .delete(productVariants)
          .where(
            and(
              eq(productVariants.productId, productId),
              notInArray(productVariants.size, normalizedSizes),
            ),
          );

        for (const variant of reconciledVariants) {
          await tx
            .insert(productVariants)
            .values({
              productId,
              size: variant.size,
              stock: variant.stock,
            })
            .onConflictDoUpdate({
              target: [productVariants.productId, productVariants.size],
              set: { stock: variant.stock },
            });
        }

        audit = {
          action: "update_product",
          entityType: "product",
          entityId: productId,
          before: {
            slug: existing.slug,
            name: existing.name,
            price: existing.price,
            compareAtPrice: existing.compareAtPrice,
            categoryId: existing.categoryId,
            stock: existing.stock,
            sizes: existing.sizes,
            variants: prevVariants,
          },
          after: {
            slug: data.slug,
            name: data.name,
            price: data.price,
            compareAtPrice: data.compareAtPrice,
            categoryId: data.categoryId,
            stock: totalStock,
            sizes: normalizedSizes,
            variants: reconciledVariants,
          },
        };
      } else {
        const [inserted] = await tx
          .insert(products)
          .values({
            slug: data.slug,
            name: data.name,
            description: data.description,
            details: data.details,
            price: data.price,
            compareAtPrice: data.compareAtPrice,
            categoryId: data.categoryId,
            gender: data.gender,
            images: uniqueImages,
            sizes: normalizedSizes,
            colors: data.colors,
            stock: totalStock,
            featured: data.featured,
            isNew: data.isNew,
          })
          .returning({ id: products.id });

        createdId = inserted.id;
        await tx.insert(productVariants).values(
          reconciledVariants.map((variant) => ({
            productId: inserted.id,
            size: variant.size,
            stock: variant.stock,
          })),
        );

        audit = {
          action: "create_product",
          entityType: "product",
          entityId: inserted.id,
          before: {},
          after: {
            slug: data.slug,
            name: data.name,
            price: data.price,
            compareAtPrice: data.compareAtPrice,
            categoryId: data.categoryId,
            stock: totalStock,
            variants: reconciledVariants,
          },
        };
      }
    });

    if (audit) await writeAdminAudit(audit);
    revalidateStorefrontAndAdmin();
  } catch (err) {
    if ((err as { code?: string })?.code === "23505") {
      return {
        ok: false,
        error: "Ya existe otra prenda con ese slug (URL). Cambia el slug e inténtalo de nuevo.",
        fieldErrors: { slug: "Slug duplicado" },
      };
    }
    console.error("saveProductAction error", err);
    return {
      ok: false,
      error: err instanceof DomainActionError ? err.message : "No se pudo guardar la prenda.",
    };
  }

  if (createdId !== null) {
    redirect(`/admin/productos/${createdId}?ok=created`);
  }
  return { ok: true, message: "Prenda actualizada y publicada en la tienda." };
}

export async function deleteProductAction(formData: FormData) {
  await requireAdmin();
  if (!db) return;

  const parsed = positiveIdSchema.safeParse(formData.get("id"));
  if (!parsed.success) redirect("/admin/productos?error=invalid_input");

  let errorCode: string | null = null;
  try {
    let audit: AuditEntry | null = null;
    await db.transaction(async (tx) => {
      const [existing] = await tx
        .select({ id: products.id, slug: products.slug, name: products.name, stock: products.stock })
        .from(products)
        .where(eq(products.id, parsed.data))
        .for("update");
      if (!existing) throw new DomainActionError("Prenda no encontrada");

      const [{ activeCount }] = await tx
        .select({ activeCount: sql<number>`count(*)::int` })
        .from(orderItems)
        .innerJoin(orders, eq(orderItems.orderId, orders.id))
        .where(
          and(
            eq(orderItems.productId, existing.id),
            inArray(orders.status, ["pendiente", "whatsapp", "pagado", "enviado"]),
          ),
        );

      if (activeCount > 0) {
        throw new InvalidTransitionError("Prenda en pedidos activos");
      }

      await tx.delete(products).where(eq(products.id, existing.id));
      audit = {
        action: "delete_product",
        entityType: "product",
        entityId: existing.id,
        before: { slug: existing.slug, name: existing.name, stock: existing.stock },
        after: { deleted: true },
      };
    });

    if (audit) await writeAdminAudit(audit);
    revalidateStorefrontAndAdmin();
  } catch (err) {
    console.error("deleteProductAction error", err);
    errorCode = err instanceof InvalidTransitionError ? "product_in_active_orders" : "save_failed";
  }

  if (errorCode) redirect(`/admin/productos/${parsed.data}?error=${errorCode}`);
  redirect("/admin/productos?ok=deleted");
}

export async function saveCategoryAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  await requireAdmin();
  if (!db) return { ok: false, error: "Base de datos no configurada." };

  const rawId = formData.get("id");
  const isUpdate = typeof rawId === "string" && rawId.trim() !== "";
  let categoryId = 0;
  if (isUpdate) {
    const idCheck = positiveIdSchema.safeParse(rawId);
    if (!idCheck.success) return { ok: false, error: "Categoría inválida." };
    categoryId = idCheck.data;
  }

  const rawName = String(formData.get("name") ?? "");
  const rawSlug = String(formData.get("slug") ?? "").trim() || slugify(rawName);
  const parsed = categoryPayloadSchema.safeParse({
    name: rawName,
    slug: rawSlug,
    description: String(formData.get("description") ?? ""),
    image: String(formData.get("image") ?? ""),
  });

  if (!parsed.success) {
    const mapped = mapZodIssues(parsed.error);
    return { ok: false, error: mapped.message, fieldErrors: mapped.fieldErrors };
  }

  try {
    let audit: AuditEntry | null = null;
    await db.transaction(async (tx) => {
      if (isUpdate) {
        const [existing] = await tx
          .select()
          .from(categories)
          .where(eq(categories.id, categoryId))
          .for("update");
        if (!existing) throw new DomainActionError("Categoría no encontrada.");

        await tx
          .update(categories)
          .set({
            name: parsed.data.name,
            slug: parsed.data.slug,
            description: parsed.data.description,
            image: parsed.data.image,
          })
          .where(eq(categories.id, categoryId));

        audit = {
          action: "update_category",
          entityType: "category",
          entityId: categoryId,
          before: { slug: existing.slug, name: existing.name },
          after: { slug: parsed.data.slug, name: parsed.data.name },
        };
      } else {
        const [inserted] = await tx
          .insert(categories)
          .values({
            name: parsed.data.name,
            slug: parsed.data.slug,
            description: parsed.data.description,
            image: parsed.data.image,
          })
          .returning({ id: categories.id });

        audit = {
          action: "create_category",
          entityType: "category",
          entityId: inserted.id,
          before: {},
          after: { slug: parsed.data.slug, name: parsed.data.name },
        };
      }
    });

    if (audit) await writeAdminAudit(audit);
    revalidateStorefrontAndAdmin();
    return {
      ok: true,
      message: isUpdate ? "Categoría actualizada." : "Categoría creada correctamente.",
    };
  } catch (err) {
    if ((err as { code?: string })?.code === "23505") {
      return { ok: false, error: "Ya existe otra categoría con ese slug.", fieldErrors: { slug: "Slug duplicado" } };
    }
    console.error("saveCategoryAction error", err);
    return {
      ok: false,
      error: err instanceof DomainActionError ? err.message : "No se pudo guardar la categoría.",
    };
  }
}

export async function deleteCategoryAction(formData: FormData) {
  await requireAdmin();
  if (!db) return;

  const parsed = positiveIdSchema.safeParse(formData.get("id"));
  if (!parsed.success) redirect("/admin/categorias?error=invalid_input");

  let errorCode: string | null = null;
  try {
    let audit: AuditEntry | null = null;
    await db.transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(categories)
        .where(eq(categories.id, parsed.data))
        .for("update");
      if (!existing) throw new DomainActionError("Categoría no encontrada");

      const [{ prodCount }] = await tx
        .select({ prodCount: sql<number>`count(*)::int` })
        .from(products)
        .where(eq(products.categoryId, existing.id));

      if (prodCount > 0) {
        throw new InvalidTransitionError("Categoría con prendas");
      }

      await tx.delete(categories).where(eq(categories.id, existing.id));
      audit = {
        action: "delete_category",
        entityType: "category",
        entityId: existing.id,
        before: { slug: existing.slug, name: existing.name },
        after: { deleted: true },
      };
    });

    if (audit) await writeAdminAudit(audit);
    revalidateStorefrontAndAdmin();
  } catch (err) {
    console.error("deleteCategoryAction error", err);
    errorCode = err instanceof InvalidTransitionError ? "category_has_products" : "save_failed";
  }

  if (errorCode) redirect(`/admin/categorias?error=${errorCode}`);
  redirect("/admin/categorias?ok=deleted");
}

export async function deleteNewsletterAction(formData: FormData) {
  await requireAdmin();
  if (!db) return;

  const parsed = positiveIdSchema.safeParse(formData.get("id"));
  if (!parsed.success) redirect("/admin/actividad?error=invalid_input");

  try {
    let audit: AuditEntry | null = null;
    await db.transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(newsletter)
        .where(eq(newsletter.id, parsed.data))
        .for("update");
      if (!existing) return;

      await tx.delete(newsletter).where(eq(newsletter.id, existing.id));
      audit = {
        action: "delete_newsletter",
        entityType: "newsletter",
        entityId: existing.id,
        before: { email: existing.email },
        after: { deleted: true },
      };
    });

    if (audit) await writeAdminAudit(audit);
    revalidatePath("/admin/actividad");
  } catch (err) {
    console.error("deleteNewsletterAction error", err);
    redirect("/admin/actividad?error=save_failed");
  }
  redirect("/admin/actividad?ok=newsletter_deleted");
}
