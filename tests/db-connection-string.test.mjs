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
  const outfile = resolve(outDir, "db-connection-string.mjs");
  await build({
    entryPoints: [resolve(root, "src/lib/db-connection-string.ts")],
    bundle: true,
    write: true,
    outfile,
    format: "esm",
    platform: "node",
    logLevel: "silent",
  });
  return import(pathToFileURL(outfile).href);
}

test("sslmode=require recibe compatibilidad libpq", async () => {
  const { normalizeDatabaseUrl } = await loadModule();
  const url = "postgresql://user:pass@aws-0.pooler.supabase.com:6543/postgres?sslmode=require";
  assert.equal(
    normalizeDatabaseUrl(url),
    `${url}&uselibpqcompat=true`,
  );
});

test("no duplica uselibpqcompat ni toca verify-full", async () => {
  const { normalizeDatabaseUrl } = await loadModule();
  const base = "postgresql://user:pass@host:5432/postgres";
  assert.equal(
    normalizeDatabaseUrl(`${base}?sslmode=require&uselibpqcompat=true`),
    `${base}?sslmode=require&uselibpqcompat=true`,
  );
  assert.equal(
    normalizeDatabaseUrl(`${base}?sslmode=verify-full`),
    `${base}?sslmode=verify-full`,
  );
  assert.equal(normalizeDatabaseUrl(base), base);
});

test("maneja contraseñas con '?' y otros parámetros", async () => {
  const { normalizeDatabaseUrl } = await loadModule();
  const url =
    "postgresql://user:pa?ss@host:6543/postgres?application_name=edna&sslmode=require";
  assert.equal(
    normalizeDatabaseUrl(url),
    `${url}&uselibpqcompat=true`,
  );
});
