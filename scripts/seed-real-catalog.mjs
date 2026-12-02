import { mkdirSync, rmSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";
import { config } from "dotenv";
import pg from "pg";

const { Client } = pg;
const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const tmpDir = resolve(root, "scripts", ".tmp");
const resetStock = process.argv.includes("--reset-stock");

config({ path: [resolve(root, ".env.local"), resolve(root, ".env")], quiet: true });

const connectionString =
  process.env.MIGRATION_DATABASE_URL?.trim() || process.env.DATABASE_URL?.trim();
if (!connectionString) {
  throw new Error("Define DATABASE_URL o MIGRATION_DATABASE_URL antes de cargar el catálogo real");
}

async function loadModules() {
  mkdirSync(tmpDir, { recursive: true });
  await build({
    entryPoints: [
      resolve(root, "src/db/real-catalog.ts"),
      resolve(root, "src/lib/db-connection-string.ts"),
      resolve(root, "src/lib/variants.ts"),
    ],
    bundle: true,
    write: true,
    outdir: tmpDir,
    outExtension: { ".js": ".mjs" },
    format: "esm",
    platform: "node",
    logLevel: "silent",
  });
  const [catalogMod, connMod, variantsMod] = await Promise.all([
    import(pathToFileURL(resolve(tmpDir, "db/real-catalog.mjs")).href),
    import(pathToFileURL(resolve(tmpDir, "lib/db-connection-string.mjs")).href),
    import(pathToFileURL(resolve(tmpDir, "lib/variants.mjs")).href),
  ]);
  return {
    realCategories: catalogMod.realCategories,
    realProducts: catalogMod.realProducts,
    normalizeDatabaseUrl: connMod.normalizeDatabaseUrl,
    allocateStockBySizes: variantsMod.allocateStockBySizes,
  };
}

try {
  const { realCategories, realProducts, normalizeDatabaseUrl, allocateStockBySizes } =
    await loadModules();
  const client = new Client({ connectionString: normalizeDatabaseUrl(connectionString) });

  await client.connect();
  try {
    await client.query("BEGIN");

    for (const category of realCategories) {
      await client.query(
        `insert into categories (slug, name, description, image)
         values ($1, $2, $3, $4)
         on conflict (slug) do update
         set name = excluded.name,
             description = excluded.description,
             image = excluded.image`,
        [category.slug, category.name, category.description, category.image],
      );
    }

    const { rows: categoryRows } = await client.query("select id, slug from categories");
    const categoryIds = new Map(categoryRows.map((row) => [row.slug, row.id]));

    for (const product of realProducts) {
      const categoryId = categoryIds.get(product.category);
      if (!categoryId) throw new Error(`Categoría no encontrada: ${product.category}`);

      const stockClause = resetStock ? ",\n           stock = excluded.stock" : "";
      const { rows: productRows } = await client.query(
        `insert into products
          (slug, name, description, details, price, compare_at_price, category_id, gender,
           images, sizes, colors, stock, featured, is_new)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11::jsonb, $12, $13, $14)
         on conflict (slug) do update
         set name = excluded.name,
             description = excluded.description,
             details = excluded.details,
             price = excluded.price,
             compare_at_price = excluded.compare_at_price,
             category_id = excluded.category_id,
             gender = excluded.gender,
             images = excluded.images,
             sizes = excluded.sizes,
             colors = excluded.colors${stockClause},
             featured = excluded.featured,
             is_new = excluded.is_new
         returning id`,
        [
          product.slug,
          product.name,
          product.description,
          product.details,
          product.price,
          product.compareAtPrice ?? null,
          categoryId,
          product.gender,
          product.images,
          product.sizes,
          JSON.stringify(product.colors),
          product.stock,
          product.featured ?? false,
          product.isNew ?? false,
        ],
      );

      const productId = productRows[0]?.id;
      if (productId) {
        const allocated = allocateStockBySizes(product.sizes, product.stock);
        for (const variant of allocated) {
          await client.query(
            `insert into product_variants (product_id, size, stock)
             values ($1, $2, $3)
             on conflict (product_id, size) do ${resetStock ? "update set stock = excluded.stock" : "nothing"}`,
            [productId, variant.size, variant.stock],
          );
        }
      }
    }

    await client.query("COMMIT");
    const { rows } = await client.query("select count(*)::int as count from products");
    console.log(
      `Catálogo real sincronizado (${realProducts.length} prendas, stock ${resetStock ? "reiniciado" : "preservado"}). Total en DB: ${rows[0].count}`,
    );
  } catch (err) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw err;
  } finally {
    await client.end().catch(() => undefined);
  }
} finally {
  rmSync(tmpDir, { recursive: true, force: true });
}
