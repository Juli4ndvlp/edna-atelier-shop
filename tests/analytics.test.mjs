import test from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, resolve } from "node:path";
import { mkdirSync } from "node:fs";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "..");
const outDir = resolve(here, ".tmp");

async function loadModule() {
  mkdirSync(outDir, { recursive: true });
  const outfile = resolve(outDir, "analytics.mjs");
  await build({
    entryPoints: [resolve(root, "src/lib/analytics.ts")],
    bundle: true,
    write: true,
    outfile,
    format: "esm",
    platform: "node",
    logLevel: "silent",
  });
  return import(pathToFileURL(outfile).href);
}

test("gtag empuja objetos arguments, no arrays planos", async () => {
  const { createGtagShim } = await loadModule();
  const dataLayer = [];
  const gtag = createGtagShim(() => dataLayer);
  gtag("event", "page_view", { page_location: "https://example.com/" });

  assert.equal(dataLayer.length, 1);
  const command = dataLayer[0];
  // gtag.js ignora comandos que sean arrays de JavaScript.
  assert.equal(Array.isArray(command), false);
  assert.equal(command[0], "event");
  assert.equal(command[1], "page_view");
  assert.deepEqual(command[2], { page_location: "https://example.com/" });
});

test("el shim lee el dataLayer actual tras una revocación", async () => {
  const { createGtagShim } = await loadModule();
  let dataLayer = [];
  const gtag = createGtagShim(() => dataLayer);
  gtag("event", "begin_checkout");

  // Revocar consentimiento reemplaza el array por uno nuevo.
  dataLayer = [];
  gtag("event", "add_to_cart");

  assert.equal(dataLayer.length, 1);
  assert.equal(dataLayer[0][1], "add_to_cart");
});

test("revocar consentimiento activa la bandera ga-disable además de vaciar el dataLayer", async () => {
  const { readFile } = await import("node:fs/promises");
  const component = await readFile(resolve(root, "src/components/GoogleAnalytics.tsx"), "utf8");
  const astro = await readFile(resolve(root, "apps/marketing-astro/public/scripts/ga4.js"), "utf8");

  for (const [name, source] of [
    ["GoogleAnalytics.tsx", component],
    ["ga4.js", astro],
  ]) {
    // gtag.js sigue enviando hits si solo se quita el script; la bandera corta los envíos.
    assert.match(source, /ga-disable-\$\{measurementId\}/, `${name} debe marcar ga-disable`);
  }
  assert.match(component, /setAnalyticsDisabled\(measurementId, true\)/);
  assert.match(astro, /setDisabled\(true\)/);
});

test("al revocar se expiran las cookies _ga del host completo y de sus dominios padre", async () => {
  const { readFile } = await import("node:fs/promises");
  const component = await readFile(resolve(root, "src/components/GoogleAnalytics.tsx"), "utf8");

  // gtag.js puede fijar Domain con el host completo del subdominio de Netlify.
  assert.match(component, /window\.location\.hostname,/);
  assert.match(component, /Domain=\$\{domain\}/);
});
