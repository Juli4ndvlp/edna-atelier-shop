import { createHash, timingSafeEqual } from "node:crypto";
import { revalidateTag } from "next/cache";
import { and, asc, eq, inArray, lte, sql } from "drizzle-orm";
import { db } from "@/db";
import { adminAudit, orderItems, orders, products, productVariants, rateLimitBuckets } from "@/db/schema";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const RESERVATION_STATUSES = ["pendiente", "whatsapp"] as const;
const BATCH_SIZE = 100;

function isAuthorized(request: Request): boolean {
  const secret = process.env.CRON_SECRET?.trim();
  const authorization = request.headers.get("authorization");
  if (!secret || secret.length < 32 || !authorization?.startsWith("Bearer ")) return false;

  const provided = createHash("sha256")
    .update(authorization.slice("Bearer ".length))
    .digest();
  const expected = createHash("sha256").update(secret).digest();
  return timingSafeEqual(provided, expected);
}

export async function GET(request: Request) {
  if (!isAuthorized(request)) {
    return Response.json({ error: "No autorizado" }, { status: 401 });
  }
  if (!db) {
    return Response.json({ error: "Base de datos no disponible" }, { status: 503 });
  }

  try {
    const result = await db.transaction(async (tx) => {
      const expiredOrders = await tx
        .select({ id: orders.id })
        .from(orders)
        .where(
          and(
            inArray(orders.status, [...RESERVATION_STATUSES]),
            lte(orders.reservationExpiresAt, sql`now()`),
          ),
        )
        .orderBy(asc(orders.reservationExpiresAt), asc(orders.id))
        .limit(BATCH_SIZE)
        .for("update", { skipLocked: true });

      if (expiredOrders.length === 0) return { expired: 0, releasedUnits: 0 };

      const ids = expiredOrders.map((order) => order.id);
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

      // Mismo orden de locks que POST /api/orders: productos antes que variantes.
      const sortedUpdates = [...unitsByProduct.entries()].sort((a, b) => a[0] - b[0]);
      for (const [productId, quantity] of sortedUpdates) {
        await tx
          .update(products)
          .set({ stock: sql`${products.stock} + ${quantity}` })
          .where(eq(products.id, productId));
      }

      const sortedVariantUpdates = [...unitsByVariant.values()].sort(
        (a, b) => a.productId - b.productId || a.size.localeCompare(b.size),
      );
      for (const variantUpdate of sortedVariantUpdates) {
        await tx
          .update(productVariants)
          .set({ stock: sql`${productVariants.stock} + ${variantUpdate.quantity}` })
          .where(
            and(
              eq(productVariants.productId, variantUpdate.productId),
              eq(productVariants.size, variantUpdate.size),
            ),
          );
      }

      await tx
        .update(orders)
        .set({ status: "cancelado" })
        .where(
          and(
            inArray(orders.id, ids),
            inArray(orders.status, [...RESERVATION_STATUSES]),
            lte(orders.reservationExpiresAt, sql`now()`),
          ),
        );

      return {
        expired: expiredOrders.length,
        releasedUnits: sortedUpdates.reduce((total, [, quantity]) => total + quantity, 0),
      };
    });

    if (result.expired > 0) {
      revalidateTag("catalog", { expire: 0 });
      try {
        await db.insert(adminAudit).values({
          actor: "cron",
          action: "cron_expire_stale_orders",
          entityType: "order",
          entityId: 0,
          before: { expiredCandidates: result.expired },
          after: { expired: result.expired, releasedUnits: result.releasedUnits },
        });
      } catch (auditErr) {
        console.error("cron audit write failed", auditErr);
      }
    }

    try {
      await db
        .delete(rateLimitBuckets)
        .where(lte(rateLimitBuckets.resetAt, sql`now() - interval '24 hours'`));
    } catch (cleanupErr) {
      console.error("cron rate limit cleanup failed", cleanupErr);
    }

    return Response.json({ ok: true, ...result });
  } catch (error) {
    console.error("expire orders cron failed", error);
    return Response.json({ error: "No se pudieron liberar las reservas" }, { status: 500 });
  }
}
