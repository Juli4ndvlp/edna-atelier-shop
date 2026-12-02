import { randomBytes } from "crypto";
import { revalidateTag } from "next/cache";
import { and, asc, eq, gt, inArray, or, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { orderItems, orders, products, productVariants } from "@/db/schema";
import { quoteOrderLines } from "@/lib/format";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { readJsonBody } from "@/lib/request-json";

export const dynamic = "force-dynamic";

const MAX_ACTIVE_OPEN_ORDERS_PER_CONTACT = 3;
const MAX_UNITS_PER_PRODUCT_PER_ORDER = 20;

const orderSchema = z.object({
  expectedTotal: z.number().int().nonnegative().optional(),
  customerName: z.string().trim().min(2, "Indica tu nombre").max(120),
  email: z.string().trim().email("Correo no válido").max(160),
  phone: z
    .string()
    .trim()
    .regex(/^[+\d\s()-]{7,25}$/, "Indica un teléfono o WhatsApp válido")
    .refine((value) => value.replace(/\D/g, "").length >= 7, "Indica un teléfono o WhatsApp válido"),
  address: z.string().trim().min(5, "Indica tu dirección").max(200),
  city: z.string().trim().min(2, "Indica tu ciudad").max(100),
  postalCode: z.string().trim().min(2, "Indica tu barrio o localidad").max(80),
  notes: z.string().trim().max(500).optional().default(""),
  paymentMethod: z.enum(["whatsapp", "tarjeta", "transferencia", "contrareembolso"]),
  items: z
    .array(
      z.object({
        productId: z.number().int().positive(),
        size: z.string().min(1).max(10),
        color: z.string().min(1).max(40),
        quantity: z.number().int().min(1).max(MAX_UNITS_PER_PRODUCT_PER_ORDER),
      }),
    )
    .min(1, "El carrito está vacío")
    .max(40, "El carrito tiene demasiadas líneas. Sepáralo en dos pedidos."),
});

class OrderError extends Error {
  constructor(
    message: string,
    readonly quote?: {
      subtotal: number;
      shipping: number;
      total: number;
      wholesaleApplied: boolean;
      wholesaleSavings: number;
      items: { productId: number; price: number }[];
    },
    readonly statusCode = 409,
  ) {
    super(message);
  }
}

export async function POST(request: Request) {
  const ip = getClientIp(request);
  if (!ip) {
    return Response.json({ error: "La IP del cliente no está configurada en el proxy" }, { status: 503 });
  }

  const replayRateLimit = await checkRateLimit(`orders-replay:${ip}`, 30, 1000 * 60 * 10);
  if (replayRateLimit === "unavailable") {
    return Response.json({ error: "El servicio no está disponible temporalmente" }, { status: 503 });
  }
  if (replayRateLimit === "limited") {
    return Response.json(
      { error: "Has realizado demasiados intentos. Espera unos minutos." },
      { status: 429 },
    );
  }

  const idempotencyKey = request.headers.get("idempotency-key")?.trim();
  if (
    !idempotencyKey ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      idempotencyKey,
    )
  ) {
    return Response.json({ error: "Clave de pedido no válida. Vuelve a intentarlo." }, { status: 400 });
  }

  if (!db) {
    return Response.json(
      { error: "No podemos registrar el pedido en este momento. Inténtalo más tarde." },
      { status: 503 },
    );
  }

  const database = db;

  try {
    const [replayed] = await database
      .select({ code: orders.code })
      .from(orders)
      .where(eq(orders.idempotencyKey, idempotencyKey))
      .limit(1);
    if (replayed) return Response.json({ ok: true, code: replayed.code, replayed: true });
  } catch (err) {
    console.error("order replay lookup failed", err);
    return Response.json({ error: "No se pudo verificar el pedido" }, { status: 503 });
  }

  const rateLimit = await checkRateLimit(`orders:${ip}`, 8, 1000 * 60 * 10);
  if (rateLimit === "unavailable") {
    return Response.json({ error: "El servicio no está disponible temporalmente" }, { status: 503 });
  }
  if (rateLimit === "limited") {
    return Response.json(
      { error: "Has realizado demasiados intentos. Espera unos minutos." },
      { status: 429 },
    );
  }

  const body = await readJsonBody(request, 64 * 1024);
  if (!body.ok && body.reason === "too_large") {
    return Response.json({ error: "La solicitud supera el tamaño permitido" }, { status: 413 });
  }
  if (!body.ok) {
    return Response.json({ error: "Solicitud no válida" }, { status: 400 });
  }

  const parsed = orderSchema.safeParse(body.value);
  if (!parsed.success) {
    return Response.json(
      { error: parsed.error.issues[0]?.message ?? "Datos no válidos" },
      { status: 400 },
    );
  }
  const data = parsed.data;
  const normalizedEmail = data.email.trim().toLowerCase();
  const normalizedPhoneDigits = data.phone.replace(/\D/g, "");

  try {
    let createdOrder: { id: number; code: string } | undefined;
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const code = `EA-${randomBytes(6).toString("hex").toUpperCase()}`;
      try {
        createdOrder = await database.transaction(async (tx) => {
          const [{ activeCount }] = await tx
            .select({ activeCount: sql<number>`count(*)::int` })
            .from(orders)
            .where(
              and(
                inArray(orders.status, ["pendiente", "whatsapp"]),
                gt(orders.reservationExpiresAt, sql`now()`),
                or(
                  sql`lower(trim(${orders.email})) = ${normalizedEmail}`,
                  sql`regexp_replace(${orders.phone}, '\D', '', 'g') = ${normalizedPhoneDigits}`,
                ),
              ),
            );
          if (activeCount >= MAX_ACTIVE_OPEN_ORDERS_PER_CONTACT) {
            throw new OrderError(
              "Ya tienes pedidos activos pendientes de confirmación. Escríbenos por WhatsApp si necesitas modificar uno.",
              undefined,
              429,
            );
          }

          const ids = [...new Set(data.items.map((i) => i.productId))];
          const rows = await tx
            .select()
            .from(products)
            .where(inArray(products.id, ids))
            .orderBy(asc(products.id))
            .for("update");
          const byId = new Map(rows.map((p) => [p.id, p]));

          const variantRows = await tx
            .select()
            .from(productVariants)
            .where(inArray(productVariants.productId, ids))
            .orderBy(asc(productVariants.productId), asc(productVariants.id))
            .for("update");

          const variantsByProduct = new Map<number, Map<string, { id: number; stock: number }>>();
          for (const v of variantRows) {
            let sizeMap = variantsByProduct.get(v.productId);
            if (!sizeMap) {
              sizeMap = new Map();
              variantsByProduct.set(v.productId, sizeMap);
            }
            sizeMap.set(v.size, { id: v.id, stock: v.stock });
          }

          const qtyByProduct = new Map<number, number>();
          const qtyByVariantKey = new Map<string, { productId: number; size: string; qty: number }>();

          for (const item of data.items) {
            const nextQty = (qtyByProduct.get(item.productId) ?? 0) + item.quantity;
            if (nextQty > MAX_UNITS_PER_PRODUCT_PER_ORDER) {
              throw new OrderError(
                `Para más de ${MAX_UNITS_PER_PRODUCT_PER_ORDER} unidades por prenda cotiza por WhatsApp mayorista`,
              );
            }
            qtyByProduct.set(item.productId, nextQty);

            const vKey = `${item.productId}::${item.size}`;
            const prevV = qtyByVariantKey.get(vKey);
            qtyByVariantKey.set(vKey, {
              productId: item.productId,
              size: item.size,
              qty: (prevV?.qty ?? 0) + item.quantity,
            });
          }

          const lines = data.items.map((item) => {
            const p = byId.get(item.productId);
            if (!p) throw new OrderError("Un producto del carrito ya no está disponible");
            if (!p.sizes.includes(item.size)) throw new OrderError(`Talla no válida para ${p.name}`);
            if (!p.colors.some((c) => c.name === item.color)) {
              throw new OrderError(`Color no válido para ${p.name}`);
            }
            return { p, item };
          });

          for (const [, vReq] of qtyByVariantKey) {
            const p = byId.get(vReq.productId)!;
            const sizeMap = variantsByProduct.get(vReq.productId);
            if (sizeMap) {
              const vRow = sizeMap.get(vReq.size);
              const available = vRow?.stock ?? 0;
              if (available < vReq.qty) {
                throw new OrderError(
                  available === 0
                    ? `${p.name} está agotado en talla ${vReq.size}`
                    : `Solo quedan ${available} unidades de ${p.name} en talla ${vReq.size}`,
                );
              }
            }
          }

          for (const [pid, qty] of qtyByProduct) {
            const p = byId.get(pid)!;
            if (p.stock < qty) {
              throw new OrderError(
                p.stock === 0
                  ? `${p.name} está agotado`
                  : `Solo quedan ${p.stock} unidades de ${p.name}`,
              );
            }
          }

          const quote = quoteOrderLines(
            lines.map(({ p, item }) => ({
              productId: p.id,
              unitPrice: p.price,
              quantity: item.quantity,
            })),
          );

          if (data.expectedTotal !== undefined && data.expectedTotal !== quote.total) {
            throw new OrderError(
              "El precio o el envío cambió. Revisa el nuevo total y confirma otra vez.",
              {
                subtotal: quote.subtotal,
                shipping: quote.shipping,
                total: quote.total,
                wholesaleApplied: quote.wholesaleApplied,
                wholesaleSavings: quote.wholesaleSavings,
                items: lines.map(({ p }, idx) => ({
                  productId: p.id,
                  price: quote.lines[idx].unitPrice,
                })),
              },
            );
          }

          const [order] = await tx
            .insert(orders)
            .values({
              code,
              idempotencyKey,
              customerName: data.customerName,
              email: data.email,
              phone: data.phone,
              address: data.address,
              city: data.city,
              postalCode: data.postalCode,
              notes: data.notes,
              paymentMethod: data.paymentMethod,
              status: data.paymentMethod === "whatsapp" ? "whatsapp" : "pendiente",
              reservationExpiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
              subtotal: quote.subtotal,
              shipping: quote.shipping,
              total: quote.total,
            })
            .returning({ id: orders.id, code: orders.code });

          await tx.insert(orderItems).values(
            lines.map(({ p, item }, idx) => ({
              orderId: order.id,
              productId: p.id,
              name: p.name,
              image: p.images[0] ?? "",
              size: item.size,
              color: item.color,
              price: quote.lines[idx].unitPrice,
              quantity: item.quantity,
            })),
          );

          const sortedVariantUpdates = [...qtyByVariantKey.values()].sort(
            (a, b) => a.productId - b.productId || a.size.localeCompare(b.size),
          );
          for (const vReq of sortedVariantUpdates) {
            const sizeMap = variantsByProduct.get(vReq.productId);
            const vRow = sizeMap?.get(vReq.size);
            if (!vRow) continue;
            const res = await tx
              .update(productVariants)
              .set({ stock: sql`${productVariants.stock} - ${vReq.qty}` })
              .where(
                sql`${productVariants.id} = ${vRow.id} and ${productVariants.stock} >= ${vReq.qty}`,
              )
              .returning({ id: productVariants.id });
            if (res.length === 0) throw new OrderError("El stock cambió, inténtalo de nuevo");
          }

          const sortedUpdates = [...qtyByProduct.entries()].sort((a, b) => a[0] - b[0]);
          for (const [pid, qty] of sortedUpdates) {
            const res = await tx
              .update(products)
              .set({ stock: sql`${products.stock} - ${qty}` })
              .where(sql`${products.id} = ${pid} and ${products.stock} >= ${qty}`)
              .returning({ id: products.id });
            if (res.length === 0) throw new OrderError("El stock cambió, inténtalo de nuevo");
          }

          return order;
        });
        break;
      } catch (error) {
        if ((error as { code?: string })?.code === "23505") {
          const [replayed] = await database
            .select({ code: orders.code })
            .from(orders)
            .where(eq(orders.idempotencyKey, idempotencyKey))
            .limit(1);
          if (replayed) return Response.json({ ok: true, code: replayed.code, replayed: true });
          if (attempt < 2) continue;
        }
        throw error;
      }
    }
    if (!createdOrder) throw new Error("Could not allocate an order ID");

    revalidateTag("catalog", { expire: 0 });
    return Response.json({ ok: true, code: createdOrder.code }, { status: 201 });
  } catch (err) {
    if (err instanceof OrderError) {
      if (err.quote) return Response.json({ error: err.message, quote: err.quote }, { status: err.statusCode });
      return Response.json({ error: err.message }, { status: err.statusCode });
    }
    if ((err as { code?: string })?.code === "23505") {
      try {
        const [replayed] = await database
          .select({ code: orders.code })
          .from(orders)
          .where(eq(orders.idempotencyKey, idempotencyKey))
          .limit(1);
        if (replayed) return Response.json({ ok: true, code: replayed.code, replayed: true });
      } catch {
        // La excepción original aporta el diagnóstico si no era una repetición idempotente.
      }
    }
    console.error("order error", err);
    return Response.json({ error: "No se pudo crear el pedido" }, { status: 500 });
  }
}
