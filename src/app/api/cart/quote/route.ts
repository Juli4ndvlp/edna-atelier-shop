import { asc, inArray } from "drizzle-orm";
import { z } from "zod";
import { db, isDatabaseConfigured } from "@/db";
import { products, productVariants } from "@/db/schema";
import { quoteOrderLines } from "@/lib/format";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { readJsonBody } from "@/lib/request-json";
import { allocateStockBySizes } from "@/lib/variants";

export const dynamic = "force-dynamic";

const quoteSchema = z.object({
  items: z
    .array(
      z.object({
        productId: z.number().int().positive(),
        size: z.string().min(1).max(10),
        color: z.string().min(1).max(40).optional().default(""),
        quantity: z.number().int().min(1).max(20),
      }),
    )
    .min(1)
    .max(40, "El carrito tiene demasiadas líneas. Sepáralo en dos pedidos."),
});

export async function POST(request: Request) {
  const ip = getClientIp(request);
  if (!ip) {
    return Response.json({ error: "La IP del cliente no está configurada en el proxy" }, { status: 503 });
  }
  const rl = await checkRateLimit(`cart-quote:${ip}`, 60, 1000 * 60 * 10);
  if (rl === "unavailable") {
    return Response.json({ error: "El servicio no está disponible temporalmente" }, { status: 503 });
  }
  if (rl === "limited") {
    return Response.json({ error: "Demasiadas consultas seguidas" }, { status: 429 });
  }

  const body = await readJsonBody(request, 32 * 1024);
  if (!body.ok) {
    return Response.json({ error: "Solicitud no válida" }, { status: body.reason === "too_large" ? 413 : 400 });
  }
  const parsed = quoteSchema.safeParse(body.value);
  if (!parsed.success) {
    return Response.json({ error: "Carrito no válido" }, { status: 400 });
  }

  const reqItems = parsed.data.items;
  const productIds = [...new Set(reqItems.map((i) => i.productId))];

  type LiveProduct = {
    id: number;
    name: string;
    price: number;
    stock: number;
    sizes: string[];
    variants: Map<string, number>;
  };

  let byId: Map<number, LiveProduct>;

  if (!isDatabaseConfigured || !db) {
    if (process.env.NODE_ENV === "production") {
      return Response.json({ error: "Base de datos requerida en producción" }, { status: 503 });
    }
    const { seedProducts } = await import("@/db/seed-data");
    byId = new Map(
      seedProducts.map((p, idx) => {
        const id = idx + 1;
        return [
          id,
          {
            id,
            name: p.name,
            price: p.price,
            stock: p.stock,
            sizes: p.sizes,
            variants: new Map(allocateStockBySizes(p.sizes, p.stock).map((v) => [v.size, v.stock])),
          },
        ];
      }),
    );
  } else {
    try {
      const rows = await db
        .select({
          id: products.id,
          name: products.name,
          price: products.price,
          stock: products.stock,
          sizes: products.sizes,
        })
        .from(products)
        .where(inArray(products.id, productIds));

      const variantMap = new Map<number, Map<string, number>>();
      try {
        const vRows = await db
          .select({
            productId: productVariants.productId,
            size: productVariants.size,
            stock: productVariants.stock,
          })
          .from(productVariants)
          .where(inArray(productVariants.productId, productIds))
          .orderBy(asc(productVariants.id));
        for (const vr of vRows) {
          let m = variantMap.get(vr.productId);
          if (!m) {
            m = new Map();
            variantMap.set(vr.productId, m);
          }
          m.set(vr.size, vr.stock);
        }
      } catch (err) {
        if ((err as { code?: string })?.code !== "42P01") throw err;
      }

      byId = new Map(
        rows.map((r) => {
          const existingVariants = variantMap.get(r.id);
          const fallbackMap = new Map(
            allocateStockBySizes(r.sizes, r.stock).map((v) => [v.size, v.stock]),
          );
          return [
            r.id,
            {
              id: r.id,
              name: r.name,
              price: r.price,
              stock: r.stock,
              sizes: r.sizes,
              variants: existingVariants && existingVariants.size > 0 ? existingVariants : fallbackMap,
            },
          ];
        }),
      );
    } catch (err) {
      console.error("cart quote query failed", err);
      return Response.json({ error: "No se pudo consultar el catálogo" }, { status: 503 });
    }
  }

  const validLines = reqItems
    .map((item, idx) => ({ item, idx, product: byId.get(item.productId) }))
    .filter((entry): entry is { item: (typeof reqItems)[number]; idx: number; product: LiveProduct } =>
      Boolean(entry.product),
    );

  const quote = quoteOrderLines(
    validLines.map(({ product, item }) => ({
      productId: product.id,
      unitPrice: product.price,
      quantity: item.quantity,
    })),
  );

  const linePriceByIdx = new Map(validLines.map(({ idx }, qIdx) => [idx, quote.lines[qIdx]]));

  // Dos líneas del mismo producto y talla (por color) comparten el stock de esa talla.
  const qtyBySize = new Map<string, number>();
  for (const item of reqItems) {
    const key = `${item.productId}::${item.size}`;
    qtyBySize.set(key, (qtyBySize.get(key) ?? 0) + item.quantity);
  }

  const itemsOut = reqItems.map((item, idx) => {
    const product = byId.get(item.productId);
    if (!product) {
      return {
        productId: item.productId,
        size: item.size,
        price: 0,
        regularPrice: 0,
        availableStock: 0,
        available: false,
        issue: "Esta prenda ya no está disponible.",
      };
    }
    const validSize = product.sizes.includes(item.size);
    const sizeStock = validSize
      ? Math.min(product.stock, product.variants.get(item.size) ?? 0)
      : 0;
    const quoted = linePriceByIdx.get(idx);
    const requestedForSize = qtyBySize.get(`${item.productId}::${item.size}`) ?? item.quantity;
    const available = validSize && sizeStock >= requestedForSize;
    const issue = !validSize
      ? `Talla ${item.size} no disponible para ${product.name}`
      : sizeStock === 0
        ? `${product.name} agotado en talla ${item.size}`
        : sizeStock < requestedForSize
          ? `Solo quedan ${sizeStock} en talla ${item.size}`
          : undefined;

    return {
      productId: product.id,
      size: item.size,
      price: quoted?.unitPrice ?? product.price,
      regularPrice: product.price,
      availableStock: sizeStock,
      available,
      issue,
    };
  });

  return Response.json({
    ok: true,
    totalUnits: quote.totalUnits,
    wholesaleApplied: quote.wholesaleApplied,
    regularSubtotal: quote.regularSubtotal,
    subtotal: quote.subtotal,
    wholesaleSavings: quote.wholesaleSavings,
    shipping: quote.shipping,
    total: quote.total,
    items: itemsOut,
  });
}
