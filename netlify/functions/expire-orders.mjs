// Netlify Scheduled Function: libera reservas de inventario vencidas cada 15 minutos.
// No contiene secretos: toma CRON_SECRET y la URL del sitio desde el panel de Netlify.

const SITE_URL_KEYS = ["NEXT_PUBLIC_SITE_URL", "URL", "DEPLOY_PRIME_URL"];

function resolveSiteUrl() {
  for (const key of SITE_URL_KEYS) {
    const raw = process.env[key]?.trim();
    if (!raw) continue;
    try {
      const parsed = new URL(raw);
      const isLocal = parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1";
      if (parsed.protocol === "https:" || isLocal) return parsed;
    } catch {
      // Ignora valores inválidos y prueba el siguiente.
    }
  }
  return null;
}

export default async function expireOrders() {
  const siteUrl = resolveSiteUrl();
  const secret = process.env.CRON_SECRET?.trim();

  if (!siteUrl || !secret || secret.length < 32) {
    console.error("expire-orders: falta CRON_SECRET (32+ caracteres) o la URL publica del sitio");
    return new Response("configuracion incompleta", { status: 500 });
  }

  const endpoint = new URL("/api/cron/expire-orders", siteUrl);
  try {
    const response = await fetch(endpoint, {
      headers: { authorization: `Bearer ${secret}` },
      redirect: "manual",
      signal: AbortSignal.timeout(15_000),
    });
    const raw = await response.text();
    console.log(`expire-orders ${response.status}: ${raw}`);
    if (!response.ok) {
      return new Response("error", { status: 500 });
    }
    try {
      const parsed = JSON.parse(raw);
      return new Response(null, { status: parsed?.ok === true ? 204 : 500 });
    } catch {
      return new Response("respuesta invalida", { status: 500 });
    }
  } catch (error) {
    console.error("expire-orders: fallo la llamada al endpoint", error);
    return new Response("error", { status: 500 });
  }
}

export const config = {
  schedule: "*/15 * * * *",
};
