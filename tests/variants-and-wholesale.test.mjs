import test from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "..");
const outDir = resolve(here, ".tmp");

async function loadModules() {
  mkdirSync(outDir, { recursive: true });
  const formatOut = resolve(outDir, "format.mjs");
  const variantsOut = resolve(outDir, "variants.mjs");
  await Promise.all([
    build({
      entryPoints: [resolve(root, "src/lib/format.ts")],
      bundle: true,
      write: true,
      outfile: formatOut,
      format: "esm",
      platform: "node",
      logLevel: "silent",
    }),
    build({
      entryPoints: [resolve(root, "src/lib/variants.ts")],
      bundle: true,
      write: true,
      outfile: variantsOut,
      format: "esm",
      platform: "node",
      logLevel: "silent",
    }),
  ]);
  return {
    format: await import(pathToFileURL(formatOut).href),
    variants: await import(pathToFileURL(variantsOut).href),
  };
}

test("allocateStockBySizes reparte todo el stock de forma exacta entre tallas", async () => {
  const { variants } = await loadModules();
  const sizes = ["XS", "S", "M", "L", "XL"];
  const alloc14 = variants.allocateStockBySizes(sizes, 14);
  assert.equal(alloc14.length, 5);
  assert.equal(
    alloc14.reduce((sum, item) => sum + item.stock, 0),
    14,
  );
  assert.deepEqual(
    alloc14.map((item) => item.stock),
    [3, 3, 3, 3, 2],
  );

  const alloc12 = variants.allocateStockBySizes(sizes, 12);
  assert.deepEqual(
    alloc12.map((item) => item.stock),
    [2, 3, 3, 2, 2],
  );
});

test("quoteOrderLines aplica 15% mayorista desde 6 unidades y recalcula envío", async () => {
  const { format } = await loadModules();

  const retail = format.quoteOrderLines([
    { productId: 1, unitPrice: 80000, quantity: 2 },
  ]);
  assert.equal(retail.wholesaleApplied, false);
  assert.equal(retail.subtotal, 160000);
  assert.equal(retail.shipping, 12000);
  assert.equal(retail.total, 172000);

  const wholesale = format.quoteOrderLines([
    { productId: 1, unitPrice: 80000, quantity: 6 },
  ]);
  assert.equal(wholesale.wholesaleApplied, true);
  assert.equal(wholesale.regularSubtotal, 480000);
  assert.equal(wholesale.subtotal, 408000);
  assert.equal(wholesale.wholesaleSavings, 72000);
  assert.equal(wholesale.shipping, 0);
  assert.equal(wholesale.total, 408000);
});
