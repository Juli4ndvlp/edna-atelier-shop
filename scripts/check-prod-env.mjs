import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { config } from "dotenv";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
config({ path: [resolve(root, ".env.local"), resolve(root, ".env")], quiet: true });

const SUPPORTED_IP_HEADERS = new Set([
  "x-nf-client-connection-ip",
  "x-real-ip",
  "x-forwarded-for",
]);

const checks = [];

function check(name, pass, message) {
  checks.push({ name, pass, message });
}

const dbUrl = process.env.DATABASE_URL?.trim() ?? "";
let dbOk = false;
let dbMessage = "Falta DATABASE_URL";
if (dbUrl) {
  try {
    const parsedDb = new URL(dbUrl);
    const sslMode = parsedDb.searchParams.get("sslmode")?.toLowerCase();
    const validScheme = parsedDb.protocol === "postgres:" || parsedDb.protocol === "postgresql:";
    const validSsl = sslMode === "require" || sslMode === "verify-full";
    if (!validScheme) dbMessage = "DATABASE_URL debe usar el esquema postgres:// o postgresql://";
    else if (!validSsl) dbMessage = "DATABASE_URL debe incluir ?sslmode=require o verify-full";
    else dbOk = true;
  } catch {
    dbMessage = "DATABASE_URL no es una URL válida";
  }
}
check("DATABASE_URL", dbOk, dbMessage);

const adminPw = process.env.ADMIN_PASSWORD?.trim() ?? "";
check(
  "ADMIN_PASSWORD",
  adminPw.length >= 16 && adminPw !== "CambiaEstaClaveSeguraEdna2026!",
  "Debe tener al menos 16 caracteres y no usar valores de ejemplo",
);

const sessionSecret = process.env.ADMIN_SESSION_SECRET?.trim() ?? "";
check(
  "ADMIN_SESSION_SECRET",
  sessionSecret.length >= 32 && sessionSecret !== adminPw,
  "Debe tener 32+ caracteres y ser distinto a ADMIN_PASSWORD",
);

const cronSecret = process.env.CRON_SECRET?.trim() ?? "";
check(
  "CRON_SECRET",
  cronSecret.length >= 32 && cronSecret !== sessionSecret && cronSecret !== adminPw,
  "Debe tener 32+ caracteres independientes",
);

const ipHeader = process.env.TRUSTED_CLIENT_IP_HEADER?.trim().toLowerCase() ?? "";
check(
  "TRUSTED_CLIENT_IP_HEADER",
  SUPPORTED_IP_HEADERS.has(ipHeader),
  "Configurar tras validar el proxy (x-nf-client-connection-ip, x-real-ip o x-forwarded-for)",
);

let siteOk = false;
try {
  const parsed = new URL(process.env.NEXT_PUBLIC_SITE_URL?.trim() ?? "");
  const isLocal = parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1" || parsed.hostname === "[::1]";
  siteOk = parsed.protocol === "https:" && Boolean(parsed.host) && !isLocal && !parsed.username && !parsed.password;
} catch {
  siteOk = false;
}
check("NEXT_PUBLIC_SITE_URL", siteOk, "Debe ser una URL https:// pública y canónica válida");

const rawWa = process.env.NEXT_PUBLIC_WHATSAPP_NUMBER?.trim() ?? "";
const rawWaDigits = rawWa.replace(/\D/g, "");
const waFormatOk = /^\+?[\d\s().-]+$/.test(rawWa);
// La app antepone 57 a un celular colombiano de 10 dígitos; el validador debe hacer lo mismo.
const waDigits = /^3\d{9}$/.test(rawWaDigits) ? `57${rawWaDigits}` : rawWaDigits;
check(
  "NEXT_PUBLIC_WHATSAPP_NUMBER",
  waFormatOk &&
    waDigits.length >= 10 &&
    waDigits.length <= 15 &&
    waDigits !== "573000000000",
  "Debe ser un número válido (10-15 dígitos, con prefijo o celular colombiano, nunca 573000000000)",
);

const gaId = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID?.trim() ?? "";
if (gaId) {
  check(
    "NEXT_PUBLIC_GA_MEASUREMENT_ID",
    /^G-[A-Z0-9]+$/.test(gaId),
    "Si se define, debe tener formato G-XXXXXXXXXX",
  );
}

let failed = 0;
for (const entry of checks) {
  if (entry.pass) {
    console.log(`OK   ${entry.name}`);
  } else {
    failed += 1;
    console.error(`FAIL ${entry.name}: ${entry.message}`);
  }
}

if (failed > 0) {
  console.error(`\nFaltan ${failed} requisitos para producción.`);
  process.exit(1);
}
console.log("\nTodas las variables de producción cumplen los requisitos.");
