import { sql } from "drizzle-orm";
import { db, isDatabaseConfigured } from "@/db";
import { isAdminConfigured } from "@/lib/admin-auth";
import { isTrustedClientIpHeaderConfigured } from "@/lib/rate-limit";
import { parseSiteUrl } from "@/lib/site";
import { isDemoWhatsAppNumber } from "@/lib/whatsapp";

export const dynamic = "force-dynamic";

function isCronSecretConfigured(): boolean {
  const secret = process.env.CRON_SECRET?.trim();
  return Boolean(secret && secret.length >= 32);
}

export async function GET() {
  const isProd = process.env.NODE_ENV === "production";
  const siteUrlConfigured = Boolean(parseSiteUrl(process.env.NEXT_PUBLIC_SITE_URL));
  const whatsappConfigured = !isDemoWhatsAppNumber();
  const clientIpHeaderConfigured = isTrustedClientIpHeaderConfigured();
  const adminConfigured = isAdminConfigured();
  const cronConfigured = isCronSecretConfigured();

  const statusSummary = {
    siteUrlConfigured,
    whatsappConfigured,
    clientIpHeaderConfigured,
    adminConfigured,
    cronConfigured,
  };

  if (!isDatabaseConfigured || !db) {
    if (isProd) {
      return Response.json(
        { ok: false, mode: "database-unconfigured", ...statusSummary },
        { status: 503 },
      );
    }
    return Response.json({
      ok: true,
      mode: "static-catalog",
      ...statusSummary,
    });
  }

  if (isProd && (!whatsappConfigured || !clientIpHeaderConfigured || !adminConfigured || !cronConfigured)) {
    return Response.json(
      { ok: false, mode: "env-unconfigured", ...statusSummary },
      { status: 503 },
    );
  }

  try {
    await db.execute(sql`select 1`);
    return Response.json({
      ok: true,
      mode: "database",
      ...statusSummary,
    });
  } catch {
    return Response.json(
      { ok: false, mode: "database-unavailable", ...statusSummary },
      { status: 503 },
    );
  }
}
