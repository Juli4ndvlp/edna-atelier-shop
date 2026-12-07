import Link from "next/link";
import type { Metadata } from "next";
import { and, desc, eq, getTableColumns, ilike, inArray, lte, or, sql, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { orderItems, orders, products } from "@/db/schema";
import { OrderNotesForm } from "@/components/admin/OrderNotesForm";
import { requireAdmin } from "@/lib/admin-auth";
import { ensureSeeded } from "@/lib/catalog";
import { ORDER_STATUSES, ORDER_TRANSITIONS, formatPrice } from "@/lib/format";
import {
  expireStaleReservationsAction,
  extendOrderReservationAction,
  updateOrderStatus,
} from "../actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Pedidos y resumen",
  robots: { index: false, follow: false },
};

const PAGE_SIZE = 25;

const badge: Record<string, string> = {
  pendiente: "border border-ink bg-burgundy text-white",
  pagado: "border border-olive-deep bg-olive text-white",
  whatsapp: "border border-brass bg-white text-ink",
  enviado: "border border-ink/30 bg-ink/10 text-ink",
  entregado: "border border-olive bg-olive-deep text-white",
  devuelto: "border border-olive/50 bg-white text-olive",
  cancelado: "border border-burgundy-deep/45 bg-white text-burgundy-deep",
};

const ADMIN_ERROR_MESSAGES: Record<string, string> = {
  invalid_input: "Revisa los datos enviados antes de guardar.",
  invalid_transition: "Ese cambio de estado no está permitido para la orden seleccionada.",
  save_failed: "No se pudo guardar el cambio en la base de datos. Inténtalo de nuevo.",
};

function getOkMessage(okParam?: string): string | undefined {
  if (!okParam) return undefined;
  if (okParam === "reservation_extended") {
    return "Reserva extendida por 24 horas adicionales.";
  }
  const expiredMatch = /^expired_(\d+)_(\d+)$/.exec(okParam);
  if (expiredMatch) {
    const expired = Number(expiredMatch[1]);
    const units = Number(expiredMatch[2]);
    if (expired === 0) return "No había reservas vencidas pendientes por liberar.";
    return `Se cancelaron ${expired} pedidos vencidos y se devolvieron ${units} unidades al stock.`;
  }
  return undefined;
}

function getAvailableStatuses(status: string) {
  const current = ORDER_STATUSES.find((candidate) => candidate === status);
  return current ? [current, ...ORDER_TRANSITIONS[current]] : [];
}

function buildCustomerWhatsAppHref(phone: string, code: string, customerName: string): string | null {
  const digits = phone.replace(/\D/g, "");
  if (digits.length < 10) return null;
  const intlDigits =
    digits.length === 10 && digits.startsWith("3") ? `57${digits}` : digits;
  if (intlDigits.length > 15) return null;
  const message = `Hola ${customerName}, te escribimos de EDNA ATELIER sobre tu pedido ${code}.`;
  return `https://wa.me/${intlDigits}?text=${encodeURIComponent(message)}`;
}

function formatBogotaDate(date: Date): string {
  return new Intl.DateTimeFormat("es-CO", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "America/Bogota",
  }).format(date);
}

export default async function AdminOrdersPage({
  searchParams,
}: {
  searchParams?: Promise<{ ok?: string; error?: string; estado?: string; q?: string; page?: string }>;
}) {
  await requireAdmin();
  const sp = (await searchParams) ?? {};
  const errorMessage =
    sp.error && Object.hasOwn(ADMIN_ERROR_MESSAGES, sp.error)
      ? ADMIN_ERROR_MESSAGES[sp.error]
      : undefined;
  const okMessage = getOkMessage(sp.ok);

  const statusFilter =
    sp.estado === "abiertos" || ORDER_STATUSES.some((s) => s === sp.estado) ? sp.estado : "";
  const queryFilter = (sp.q ?? "").trim().slice(0, 80);
  const page = Math.max(1, Number.parseInt(sp.page ?? "1", 10) || 1);

  if (!db) {
    return (
      <div className="glass-surface mx-auto max-w-2xl rounded-xl p-8 text-center">
        <h1 className="font-display text-2xl font-bold">Modo sin base de datos</h1>
        <p className="mt-3 text-ink/75">
          Configura <code>DATABASE_URL</code> en <code>.env.local</code> para gestionar pedidos,
          productos e inventario en PostgreSQL.
        </p>
      </div>
    );
  }

  await ensureSeeded();

  const orderConds: SQL[] = [];
  if (statusFilter === "abiertos") {
    orderConds.push(inArray(orders.status, ["pendiente", "whatsapp"]));
  } else if (statusFilter) {
    orderConds.push(eq(orders.status, statusFilter));
  }
  if (queryFilter) {
    const clean = queryFilter.replace(/[%_]/g, "");
    if (clean) {
      const term = `%${clean}%`;
      const qCond = or(
        ilike(orders.code, term),
        ilike(orders.customerName, term),
        ilike(orders.phone, term),
        ilike(orders.email, term),
      );
      if (qCond) orderConds.push(qCond);
    }
  }
  const whereOrders = orderConds.length ? and(...orderConds) : undefined;

  const [filteredCountRow, allOrders, [stats], [staleStats], [catalogStats]] = await Promise.all([
    db
      .select({ total: sql<number>`count(*)::int` })
      .from(orders)
      .where(whereOrders),
    db
      .select({
        ...getTableColumns(orders),
        isExpired: sql<boolean>`(${orders.status} in ('pendiente', 'whatsapp') and ${orders.reservationExpiresAt} is not null and ${orders.reservationExpiresAt} <= now())`,
      })
      .from(orders)
      .where(whereOrders)
      .orderBy(desc(orders.createdAt))
      .limit(PAGE_SIZE)
      .offset((page - 1) * PAGE_SIZE),
    db
      .select({
        revenue: sql<string>`coalesce(sum(${orders.total}) filter (where ${orders.status} in ('pagado', 'enviado', 'entregado')), 0)::bigint::text`,
        count: sql<number>`count(*)::int`,
        pending: sql<number>`count(*) filter (where ${orders.status} in ('pendiente', 'whatsapp'))::int`,
      })
      .from(orders),
    db
      .select({
        staleCount: sql<number>`count(*)::int`,
      })
      .from(orders)
      .where(
        and(
          inArray(orders.status, ["pendiente", "whatsapp"]),
          lte(orders.reservationExpiresAt, sql`now()`),
        ),
      ),
    db
      .select({
        productCount: sql<number>`count(*)::int`,
        lowStockCount: sql<number>`count(*) filter (where ${products.stock} <= 5)::int`,
        outOfStockCount: sql<number>`count(*) filter (where ${products.stock} = 0)::int`,
      })
      .from(products),
  ]);

  const filteredTotal = filteredCountRow[0]?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(filteredTotal / PAGE_SIZE));

  const orderIds = allOrders.map((o) => o.id);
  const items = orderIds.length
    ? await db.select().from(orderItems).where(inArray(orderItems.orderId, orderIds))
    : [];

  const itemsByOrder = new Map<number, typeof items>();
  for (const i of items) {
    const arr = itemsByOrder.get(i.orderId) ?? [];
    arr.push(i);
    itemsByOrder.set(i.orderId, arr);
  }

  const totalRevenue = Number(stats.revenue);

  const adminHref = (patch: Partial<Record<"estado" | "q" | "page", string | undefined>>) => {
    const params = new URLSearchParams();
    const nextEstado = "estado" in patch ? patch.estado : statusFilter;
    const nextQ = "q" in patch ? patch.q : queryFilter;
    const nextPage = "page" in patch ? patch.page : undefined;
    if (nextEstado) params.set("estado", nextEstado);
    if (nextQ) params.set("q", nextQ);
    if (nextPage && nextPage !== "1") params.set("page", nextPage);
    const qs = params.toString();
    return qs ? `/admin?${qs}` : "/admin";
  };

  return (
    <div className="space-y-8">
      {errorMessage && (
        <p
          role="alert"
          className="rounded-xl border border-burgundy-deep/40 bg-white/95 px-4 py-3 text-sm font-semibold text-burgundy-deep"
        >
          {errorMessage}
        </p>
      )}
      {okMessage && (
        <p
          role="status"
          className="rounded-xl border border-olive/40 bg-white/90 px-4 py-3 text-sm font-semibold text-olive"
        >
          {okMessage}
        </p>
      )}

      <section aria-label="Indicadores del taller" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="glass-card rounded-xl p-5">
          <p className="text-sm text-ink/75">Ingresos cobrados</p>
          <p className="font-display mt-1 text-3xl font-bold text-ink">
            {formatPrice(Number.isFinite(totalRevenue) ? totalRevenue : 0)}
          </p>
          <p className="mt-1 text-xs text-ink/70">Pagados, enviados y entregados</p>
        </div>

        <div className="glass-card rounded-xl p-5">
          <p className="text-sm text-ink/75">Pedidos totales</p>
          <p className="font-display mt-1 text-3xl font-bold text-ink">{stats.count}</p>
          <p className="mt-1 text-xs font-medium text-olive">
            {stats.pending} abiertos (pendiente / WhatsApp)
          </p>
        </div>

        <div className="glass-card rounded-xl p-5">
          <p className="text-sm text-ink/75">Reservas vencidas</p>
          <p className="font-display mt-1 text-3xl font-bold text-ink">
            {staleStats.staleCount}
          </p>
          <form action={expireStaleReservationsAction} className="mt-2">
            <button
              type="submit"
              disabled={staleStats.staleCount === 0}
              className="inline-flex min-h-11 items-center text-xs font-semibold text-olive underline underline-offset-4 hover:text-ink disabled:cursor-not-allowed disabled:opacity-50"
            >
              Liberar reservas vencidas →
            </button>
          </form>
        </div>

        <div className="glass-card rounded-xl p-5">
          <p className="text-sm text-ink/75">Catálogo activo</p>
          <p className="font-display mt-1 text-3xl font-bold text-ink">
            {catalogStats.productCount} prendas
          </p>
          <p className="mt-1 text-xs text-ink/75">
            <Link href="/admin/productos" className="font-semibold text-olive underline underline-offset-4">
              {catalogStats.lowStockCount} stock bajo ({catalogStats.outOfStockCount} agotadas) →
            </Link>
          </p>
        </div>
      </section>

      <section aria-labelledby="orders-heading">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 id="orders-heading" className="font-display text-2xl font-bold text-ink">
              Pedidos ({filteredTotal})
            </h1>
            <p className="text-sm text-ink/75">
              Gestiona estados, reservas de 24 h, notas de envío y atención por WhatsApp.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <form method="GET" action="/admin" className="flex flex-wrap gap-2">
              {statusFilter && <input type="hidden" name="estado" value={statusFilter} />}
              <input
                name="q"
                defaultValue={queryFilter}
                placeholder="Buscar código, cliente o celular…"
                aria-label="Buscar pedidos"
                className="input !min-h-11 w-full sm:!w-64 !py-1.5 !text-sm"
              />
              <button type="submit" className="btn-primary !px-4 !py-1.5 text-sm">
                Buscar
              </button>
              {(statusFilter || queryFilter) && (
                <Link href="/admin" className="btn-outline !px-3 !py-1.5 text-sm">
                  Limpiar
                </Link>
              )}
            </form>
            <a href="/api/admin/export?tipo=orders" className="btn-outline !px-3.5 !py-1.5 text-sm">
              Exportar CSV
            </a>
          </div>
        </div>

        <div className="mb-4 flex flex-wrap gap-2">
          {[
            ["", "Todos"],
            ["abiertos", "Abiertos"],
            ...ORDER_STATUSES.map((s) => [s, s]),
          ].map(([val, label]) => {
            const active = statusFilter === val;
            return (
              <Link
                key={label}
                href={adminHref({ estado: val || undefined, page: "1" })}
                aria-current={active ? "true" : undefined}
                className={`inline-flex min-h-11 items-center rounded-md border px-3 py-1.5 text-xs font-semibold capitalize ${
                  active
                    ? "border-ink bg-burgundy text-white"
                    : "border-ink/20 bg-white/75 text-ink hover:border-ink"
                }`}
              >
                {label}
              </Link>
            );
          })}
        </div>

        {allOrders.length === 0 ? (
          <p className="glass-card rounded-xl p-6 text-ink/75">
            No hay pedidos que coincidan con los filtros actuales.
          </p>
        ) : (
          <div className="space-y-3">
            {allOrders.map((o) => {
              const customerWaHref = o.phone
                ? buildCustomerWhatsAppHref(o.phone, o.code, o.customerName)
                : null;
              const isOpen = o.status === "pendiente" || o.status === "whatsapp";
              const isExpired = Boolean(o.isExpired);

              return (
                <details key={o.id} className="glass-card rounded-xl p-4">
                  <summary className="flex min-h-11 cursor-pointer list-none flex-wrap items-center gap-3 text-sm">
                    <span aria-hidden="true" className="text-xs text-olive">▾</span>
                    <span className="font-mono font-semibold text-ink">{o.code}</span>
                    <span className="font-medium text-ink">{o.customerName}</span>
                    <span className="text-ink/70">{formatBogotaDate(o.createdAt)}</span>
                    <span className={`rounded-md px-2.5 py-0.5 text-xs font-semibold capitalize ${badge[o.status] ?? ""}`}>
                      {o.status}
                    </span>
                    {isOpen && o.reservationExpiresAt && (
                      <span
                        className={`rounded-md border px-2 py-0.5 text-xs font-semibold ${
                          isExpired
                            ? "border-burgundy-deep/45 bg-white text-burgundy-deep"
                            : "border-olive/35 bg-white/80 text-olive"
                        }`}
                      >
                        {isExpired
                          ? "Reserva vencida"
                          : `Reserva hasta ${formatBogotaDate(o.reservationExpiresAt)}`}
                      </span>
                    )}
                    <span className="ml-auto font-semibold text-ink">{formatPrice(o.total)}</span>
                  </summary>

                  <div className="mt-4 grid gap-6 border-t border-ink/10 pt-4 text-sm md:grid-cols-2">
                    <div>
                      <p className="font-semibold text-ink">Datos del cliente</p>
                      <p className="mt-1 text-ink/85">
                        {o.email} {o.phone && `· ${o.phone}`}
                      </p>
                      <p className="text-ink/85">
                        {o.address}, {o.postalCode} · {o.city}
                      </p>
                      <p className="mt-1 text-ink/75">
                        Método de pago: <span className="font-medium capitalize">{o.paymentMethod}</span>
                      </p>

                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        <form action={updateOrderStatus} className="flex flex-wrap gap-2">
                          <input type="hidden" name="id" value={o.id} />
                          <select
                            name="status"
                            defaultValue={o.status}
                            aria-label={`Nuevo estado del pedido ${o.code}`}
                            className="input !w-auto !py-1.5"
                          >
                            {getAvailableStatuses(o.status).map((s) => (
                              <option key={s} value={s}>
                                {s}
                              </option>
                            ))}
                          </select>
                          <button type="submit" className="btn-primary !px-4 !py-1.5">
                            Actualizar
                          </button>
                        </form>

                        {isOpen && (
                          <form action={extendOrderReservationAction}>
                            <input type="hidden" name="id" value={o.id} />
                            <button
                              type="submit"
                              className="btn-outline !px-3 !py-1.5 text-xs"
                              title="Sumar 24 horas adicionales de reserva"
                            >
                              +24h reserva
                            </button>
                          </form>
                        )}

                        {customerWaHref && (
                          <a
                            href={customerWaHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="btn-outline !px-3 !py-1.5 text-xs"
                          >
                            WhatsApp cliente →
                          </a>
                        )}
                      </div>

                      <OrderNotesForm orderId={o.id} orderCode={o.code} initialNotes={o.notes} />
                    </div>

                    <div>
                      <p className="font-semibold text-ink">Prendas del pedido</p>
                      <ul className="mt-2 divide-y divide-ink/10">
                        {(itemsByOrder.get(o.id) ?? []).map((i) => (
                          <li key={i.id} className="flex justify-between gap-2 py-1.5">
                            <span>
                              {i.quantity}× {i.name} ({i.size}, {i.color})
                            </span>
                            <span className="whitespace-nowrap font-medium">
                              {formatPrice(i.price * i.quantity)}
                            </span>
                          </li>
                        ))}
                      </ul>
                      <dl className="mt-3 space-y-1 border-t border-ink/10 pt-2 text-xs text-ink/80">
                        <div className="flex justify-between">
                          <dt>Subtotal</dt>
                          <dd>{formatPrice(o.subtotal)}</dd>
                        </div>
                        <div className="flex justify-between">
                          <dt>Envío</dt>
                          <dd>{o.shipping === 0 ? "Gratis" : formatPrice(o.shipping)}</dd>
                        </div>
                        <div className="flex justify-between text-sm font-semibold text-ink">
                          <dt>Total</dt>
                          <dd>{formatPrice(o.total)}</dd>
                        </div>
                      </dl>
                    </div>
                  </div>
                </details>
              );
            })}
          </div>
        )}

        {totalPages > 1 && (
          <nav aria-label="Paginación de pedidos" className="mt-4 flex items-center justify-between text-sm">
            <span>
              Página {page} de {totalPages}
            </span>
            <div className="flex gap-2">
              {page > 1 && (
                <Link href={adminHref({ page: String(page - 1) })} className="btn-outline !px-4 !py-1.5">
                  ← Anterior
                </Link>
              )}
              {page < totalPages && (
                <Link href={adminHref({ page: String(page + 1) })} className="btn-outline !px-4 !py-1.5">
                  Siguiente →
                </Link>
              )}
            </div>
          </nav>
        )}
      </section>
    </div>
  );
}
