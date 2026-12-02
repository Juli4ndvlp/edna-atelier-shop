import { asc, desc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { categories, newsletter, orderItems, orders, products, productVariants } from "@/db/schema";
import { isAdmin } from "@/lib/admin-auth";
import { buildCsv } from "@/lib/admin-validation";
import { discountPercent } from "@/lib/format";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  if (!(await isAdmin())) {
    return Response.json({ error: "No autorizado" }, { status: 401 });
  }
  if (!db) {
    return Response.json({ error: "Base de datos no configurada" }, { status: 503 });
  }

  const { searchParams } = new URL(request.url);
  const tipo = searchParams.get("tipo");
  const stamp = new Date().toISOString().slice(0, 10);

  if (tipo === "orders") {
    const orderRows = await db.select().from(orders).orderBy(desc(orders.createdAt)).limit(2000);
    const ids = orderRows.map((o) => o.id);
    const items = ids.length
      ? await db.select().from(orderItems).where(inArray(orderItems.orderId, ids))
      : [];

    const byOrder = new Map<number, string[]>();
    for (const item of items) {
      const list = byOrder.get(item.orderId) ?? [];
      list.push(`${item.quantity}x ${item.name} (${item.size}, ${item.color})`);
      byOrder.set(item.orderId, list);
    }

    const csv = buildCsv(
      [
        "Código",
        "Fecha",
        "Cliente",
        "Correo",
        "Teléfono",
        "Ciudad",
        "Barrio",
        "Dirección",
        "Pago",
        "Estado",
        "Vence Reserva",
        "Subtotal COP",
        "Envío COP",
        "Total COP",
        "Notas",
        "Prendas",
      ],
      orderRows.map((o) => [
        o.code,
        o.createdAt.toISOString(),
        o.customerName,
        o.email,
        o.phone,
        o.city,
        o.postalCode,
        o.address,
        o.paymentMethod,
        o.status,
        o.reservationExpiresAt ? o.reservationExpiresAt.toISOString() : "",
        o.subtotal,
        o.shipping,
        o.total,
        o.notes,
        (byOrder.get(o.id) ?? []).join(" | "),
      ]),
    );

    return new Response(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="edna-atelier-pedidos-${stamp}.csv"`,
        "Cache-Control": "no-store",
      },
    });
  }

  if (tipo === "inventory") {
    const [prodRows, varRows] = await Promise.all([
      db
        .select({
          id: products.id,
          slug: products.slug,
          name: products.name,
          categoryName: categories.name,
          gender: products.gender,
          price: products.price,
          compareAtPrice: products.compareAtPrice,
          stock: products.stock,
          colors: products.colors,
          featured: products.featured,
          isNew: products.isNew,
        })
        .from(products)
        .innerJoin(categories, eq(products.categoryId, categories.id))
        .orderBy(asc(products.id)),
      db.select().from(productVariants).orderBy(asc(productVariants.id)).catch(() => []),
    ]);

    const varsByProd = new Map<number, string[]>();
    for (const v of varRows) {
      const list = varsByProd.get(v.productId) ?? [];
      list.push(`${v.size}:${v.stock}`);
      varsByProd.set(v.productId, list);
    }

    const csv = buildCsv(
      [
        "ID",
        "Slug",
        "Prenda",
        "Categoría",
        "Género",
        "Precio COP",
        "Precio Anterior COP",
        "Descuento %",
        "Stock Total",
        "Stock por Talla",
        "Colores",
        "Destacado",
        "Nuevo",
      ],
      prodRows.map((p) => [
        p.id,
        p.slug,
        p.name,
        p.categoryName,
        p.gender,
        p.price,
        p.compareAtPrice ?? "",
        discountPercent(p.price, p.compareAtPrice),
        p.stock,
        (varsByProd.get(p.id) ?? []).join(" | "),
        p.colors.map((c) => c.name).join(" | "),
        p.featured ? "Sí" : "No",
        p.isNew ? "Sí" : "No",
      ]),
    );

    return new Response(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="edna-atelier-inventario-${stamp}.csv"`,
        "Cache-Control": "no-store",
      },
    });
  }

  if (tipo === "newsletter") {
    const rows = await db.select().from(newsletter).orderBy(desc(newsletter.createdAt)).limit(5000);
    const csv = buildCsv(
      ["ID", "Correo", "Fecha suscripción"],
      rows.map((r) => [r.id, r.email, r.createdAt.toISOString()]),
    );

    return new Response(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="edna-atelier-boletin-${stamp}.csv"`,
        "Cache-Control": "no-store",
      },
    });
  }

  return Response.json({ error: "Tipo de exportación no válido" }, { status: 400 });
}
