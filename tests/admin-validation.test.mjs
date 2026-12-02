import test from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "..");
const outDir = resolve(here, ".tmp");

async function loadAdminValidation() {
  mkdirSync(outDir, { recursive: true });
  const outfile = resolve(outDir, "admin-validation.mjs");
  await build({
    entryPoints: [resolve(root, "src/lib/admin-validation.ts")],
    bundle: true,
    write: true,
    outfile,
    format: "esm",
    platform: "node",
    logLevel: "silent",
  });
  return import(pathToFileURL(outfile).href);
}

test("slugify normaliza tildes, espacios y caracteres especiales", async () => {
  const mod = await loadAdminValidation();
  assert.equal(mod.slugify("Pijama Satén Botánica Azul!"), "pijama-saten-botanica-azul");
  assert.equal(mod.slugify("  Buzo   Niña — Edición Bogotá "), "buzo-nina-edicion-bogota");
  assert.equal(mod.slugify("---"), "");
});

test("isValidLocalMediaPath acepta rutas locales seguras y rechaza externas o traversal", async () => {
  const mod = await loadAdminValidation();
  assert.equal(mod.isValidLocalMediaPath("/collections/pijama-botanica-azul-modelo.webp"), true);
  assert.equal(mod.isValidLocalMediaPath("/images/foto-1.png"), true);
  assert.equal(mod.isValidLocalMediaPath("https://evil.example/pic.webp"), false);
  assert.equal(mod.isValidLocalMediaPath("//evil.example/pic.webp"), false);
  assert.equal(mod.isValidLocalMediaPath("/collections/../etc/passwd.webp"), false);
  assert.equal(mod.isValidLocalMediaPath("/collections/script.svg"), false);
  assert.equal(mod.isValidLocalMediaPath("javascript:alert(1)"), false);
});

test("reconcileVariantsForSizes sincroniza tallas nuevas y eliminadas conservando stock", async () => {
  const mod = await loadAdminValidation();
  const next = mod.reconcileVariantsForSizes(
    ["S", "M", "L", "XXL"],
    [
      { size: "XS", stock: 5 },
      { size: "M", stock: 12 },
    ],
    [
      { size: "S", stock: 4 },
      { size: "L", stock: 7 },
    ],
  );
  assert.deepEqual(next, [
    { size: "S", stock: 4 },
    { size: "M", stock: 12 },
    { size: "L", stock: 7 },
    { size: "XXL", stock: 0 },
  ]);
  assert.equal(mod.computeTotalStockFromVariants(next), 23);
});

test("productPayloadSchema rechaza remates con precio anterior menor o igual al actual", async () => {
  const mod = await loadAdminValidation();
  const base = {
    name: "Pijama Botánica",
    slug: "pijama-botanica",
    description: "Conjunto cómodo en algodón bogotano.",
    details: ["Algodón 100%"],
    price: 85000,
    compareAtPrice: 80000,
    categoryId: 1,
    gender: "mujer",
    images: ["/collections/pijama-botanica-azul-modelo.webp"],
    sizes: ["S", "M"],
    colors: [{ name: "Azul noche", hex: "#1E2A44" }],
    variants: [
      { size: "S", stock: 3 },
      { size: "M", stock: 5 },
    ],
    featured: false,
    isNew: true,
  };

  const invalid = mod.productPayloadSchema.safeParse(base);
  assert.equal(invalid.success, false);

  const valid = mod.productPayloadSchema.safeParse({ ...base, compareAtPrice: 110000 });
  assert.equal(valid.success, true);

  const withoutSale = mod.productPayloadSchema.safeParse({ ...base, compareAtPrice: "" });
  assert.equal(withoutSale.success, true);
  assert.equal(withoutSale.data.compareAtPrice, null);
});

test("buildCsv escapa fórmulas peligrosas e incluye BOM UTF-8", async () => {
  const mod = await loadAdminValidation();
  const csv = mod.buildCsv(
    ["Nombre", "Nota"],
    [
      ["=cmd|'/C calc'!A0", 'Texto con "comillas"'],
      ["+123", "Normal"],
    ],
  );
  assert.ok(csv.startsWith("\uFEFF"));
  assert.ok(csv.includes('"\'=cmd|\'/C calc\'!A0"'));
  assert.ok(csv.includes('"\'+123"'));
  assert.ok(csv.includes('"Texto con ""comillas"""'));
});
