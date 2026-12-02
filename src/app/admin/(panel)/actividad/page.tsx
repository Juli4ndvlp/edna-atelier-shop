import type { Metadata } from "next";
import { deleteNewsletterAction } from "@/app/admin/actions";
import { db } from "@/db";
import { getAdminActivityData } from "@/lib/admin-catalog";
import { requireAdmin } from "@/lib/admin-auth";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Boletín y bitácora",
  robots: { index: false, follow: false },
};

const ACTION_LABELS: Record<string, string> = {
  create_product: "Creación de prenda",
  update_product: "Edición de prenda",
  delete_product: "Eliminación de prenda",
  update_product_inventory: "Actualización de stock por tallas",
  update_variant_stock: "Ajuste de talla",
  update_product_stock: "Ajuste de stock",
  quick_update_product: "Cambio rápido de precio/visibilidad",
  create_category: "Nueva categoría",
  update_category: "Edición de categoría",
  delete_category: "Eliminación de categoría",
  update_order_status: "Cambio de estado de pedido",
  update_order_notes: "Nota en pedido",
  extend_order_reservation: "Extensión de reserva (+24h)",
  expire_stale_orders: "Liberación de reservas vencidas",
  delete_newsletter: "Eliminación de suscriptor",
};

function formatBogota(date: Date): string {
  return new Intl.DateTimeFormat("es-CO", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "America/Bogota",
  }).format(date);
}

export default async function AdminActivityPage({
  searchParams,
}: {
  searchParams?: Promise<{ ok?: string; error?: string }>;
}) {
  await requireAdmin();
  const sp = (await searchParams) ?? {};

  if (!db) {
    return (
      <div className="glass-surface mx-auto max-w-2xl rounded-xl p-8 text-center">
        <h1 className="font-display text-2xl font-bold">Modo sin base de datos</h1>
        <p className="mt-3 text-ink/75">
          Configura <code>DATABASE_URL</code> para consultar suscriptores y bitácora.
        </p>
      </div>
    );
  }

  const { subscribers, auditLogs, auditAvailable } = await getAdminActivityData();

  return (
    <div className="space-y-8">
      {sp.ok === "newsletter_deleted" && (
        <p role="status" className="rounded-xl border border-olive/40 bg-white/90 px-4 py-3 text-sm font-semibold text-olive">
          ✓ Suscriptor eliminado del boletín.
        </p>
      )}
      {sp.error && (
        <p role="alert" className="rounded-xl border border-red-800/35 bg-red-50 px-4 py-3 text-sm font-semibold text-red-900">
          No se pudo completar la acción solicitada.
        </p>
      )}

      {/* SUSCRIPTORES BOLETÍN */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="font-display text-2xl font-bold text-ink">
              Boletín del taller ({subscribers.length})
            </h1>
            <p className="text-sm text-ink/75">
              Correos registrados desde el pie de página para novedades y remates.
            </p>
          </div>
          <a href="/api/admin/export?tipo=newsletter" className="btn-outline !px-3.5 !py-1.5 text-sm">
            Exportar correos CSV
          </a>
        </div>

        <div className="glass-card overflow-x-auto rounded-xl">
          {subscribers.length === 0 ? (
            <p className="p-6 text-sm text-ink/75">Aún no hay suscriptores registrados.</p>
          ) : (
            <table className="w-full text-left text-sm">
              <thead className="border-b border-ink/10 text-xs text-ink/75">
                <tr>
                  <th scope="col" className="p-3">Correo</th>
                  <th scope="col" className="p-3">Fecha de registro</th>
                  <th scope="col" className="p-3 text-right">Acción</th>
                </tr>
              </thead>
              <tbody>
                {subscribers.map((sub) => (
                  <tr key={sub.id} className="border-b border-ink/10 last:border-0">
                    <td className="p-3 font-medium text-ink">{sub.email}</td>
                    <td className="p-3 text-ink/75">{formatBogota(sub.createdAt)}</td>
                    <td className="p-3 text-right">
                      <form action={deleteNewsletterAction} className="inline">
                        <input type="hidden" name="id" value={sub.id} />
                        <button
                          type="submit"
                          className="min-h-10 rounded border border-red-800/30 bg-red-50 px-3 py-1 text-xs font-semibold text-red-900 hover:bg-red-100"
                        >
                          Eliminar
                        </button>
                      </form>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>

      {/* BITÁCORA DE AUDITORÍA */}
      <section className="space-y-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-ink">Bitácora de administración</h2>
          <p className="text-sm text-ink/75">
            Últimos 100 cambios registrados en pedidos, inventario, precios y catálogo.
          </p>
        </div>

        {!auditAvailable ? (
          <p className="glass-card rounded-xl p-6 text-sm text-ink/75">
            La tabla <code>admin_audit</code> aún no existe en esta base de datos. Ejecuta{" "}
            <code>npx drizzle-kit push</code> para habilitar el historial persistente.
          </p>
        ) : auditLogs.length === 0 ? (
          <p className="glass-card rounded-xl p-6 text-sm text-ink/75">
            Todavía no hay eventos registrados en la bitácora.
          </p>
        ) : (
          <div className="space-y-2.5">
            {auditLogs.map((log) => (
              <details key={log.id} className="glass-card rounded-xl p-4 text-sm">
                <summary className="flex min-h-10 cursor-pointer flex-wrap items-center gap-3">
                  <span className="rounded border border-ink/20 bg-white/85 px-2 py-0.5 text-xs font-semibold text-ink">
                    {ACTION_LABELS[log.action] ?? log.action}
                  </span>
                  <span className="font-mono text-xs text-olive">
                    {log.entityType} #{log.entityId}
                  </span>
                  <span className="ml-auto text-xs text-ink/70">{formatBogota(log.createdAt)}</span>
                </summary>
                <div className="mt-3 grid gap-3 border-t border-ink/10 pt-3 text-xs md:grid-cols-2">
                  <div>
                    <p className="font-semibold text-ink/75">Antes</p>
                    <pre className="mt-1 overflow-x-auto rounded-lg bg-white/75 p-2.5 font-mono text-[11px] text-ink">
                      {JSON.stringify(log.before ?? {}, null, 2)}
                    </pre>
                  </div>
                  <div>
                    <p className="font-semibold text-ink/75">Después</p>
                    <pre className="mt-1 overflow-x-auto rounded-lg bg-white/75 p-2.5 font-mono text-[11px] text-ink">
                      {JSON.stringify(log.after ?? {}, null, 2)}
                    </pre>
                  </div>
                </div>
              </details>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
