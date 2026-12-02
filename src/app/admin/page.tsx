import Link from "next/link";
import type { Metadata } from "next";
import { and, asc, desc, eq, ilike, inArray, or, sql, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { orderItems, orders, products, productVariants } from "@/db/schema";
import { requireAdmin } from "@/lib/admin-auth";
import { ensureSeeded } from "@/lib/catalog";
import { ORDER_STATUSES, ORDER_TRANSITIONS, formatPrice } from "@/lib/format";
import {
  logoutAction,
  updateOrderStatus,
  updateProductStock,
  updateVariantStock,
} from "./actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Administración",
  robots: { index: false, follow: false },
};

const PAGE_SIZE = 25;

const badge: Record<string, string> = {
  pendiente: "border border-ink bg-burgundy text-white",
  pagado: "border border-ink/40 bg-burgundy/45 text-ink",
  whatsapp: "border border-ink/40 bg-burgundy/30 text-ink",
  enviado: "border border-ink/25 bg-ink/10 text-ink",
  entregado: "border border-ink/25 bg-ink/10 text-ink",
  devuelto: "border border-olive/40 bg-white text-olive",
  cancelado: "border border-red-800/30 bg-red-100 text-red-900",
};

const ADMIN_ERROR_MESSAGES: Record<string, string> = {
  invalid_input: "Revisa los datos enviados antes de guardar.",
  invalid_transition: "Ese cambio de estado no está permitido para la orden seleccionada.",
  save_failed: "No se pudo guardar el cambio en la base de datos. Inténtalo de nuevo.",
};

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

export default async function AdminPage({
  searchParams,
}: {
  searchParams?: Promise<{ error?: string; estado?: string; q?: string; page?: string }>;
}) {
  await requireAdmin();
  const sp = (await searchParams) ?? {};
  const errorMessage =
    sp.error && Object.hasOwn(ADMIN_ERROR_MESSAGES, sp.error)
      ? ADMIN_ERROR_MESSAGES[sp.error]
      : undefined;

  const statusFilter =
    sp.estado === "abiertos" || ORDER_STATUSES.some((s) => s === sp.estado) ? sp.estado : "";
  const queryFilter = (sp.q ?? "").trim().slice(0, 80);
  const page = Math.max(1, Number.parseInt(sp.page ?? "1", 10) || 1);

  if (!db) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-20 text-center">
        <div className="glass-surface rounded-xl p-8">
          <h1 className="font-display text-3xl font-bold">EDNA ATELIER · Modo sin base de datos</h1>
          <p className="mt-3 text-ink/75">
            Configura <code>DATABASE_URL</code> en <code>.env.local</code> para gestionar pedidos e
            inventario en PostgreSQL.
          </p>
          <div className="mt-6 flex justify-center gap-3">
            <Link href="/" className="btn-primary">
              Volver a la tienda
            </Link>
            <form action={logoutAction}>
              <button className="btn-outline">Salir</button>
            </form>
          </div>
        </div>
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

  const [filteredCountRow, allOrders, allProducts, [stats]] = await Promise.all([
    db
      .select({ total: sql<number>`count(*)::int` })
      .from(orders)
      .where(whereOrders),
    db
      .select()
      .from(orders)
      .where(whereOrders)
      .orderBy(desc(orders.createdAt))
      .limit(PAGE_SIZE)
      .offset((page - 1) * PAGE_SIZE),
    db.select().from(products).orderBy(asc(products.stock), asc(products.id)),
    db
      .select({
        revenue: sql<string>`coalesce(sum(${orders.total}) filter (where ${orders.status} in ('pagado', 'enviado', 'entregado')), 0)::bigint::text`,
        count: sql<number>`count(*)::int`,
        pending: sql<number>`count(*) filter (where ${orders.status} in ('pendiente', 'whatsapp'))::int`,
      })
      .from(orders),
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

  let variantsByProduct = new Map<number, { size: string; stock: number }[]>();
  try {
    const vRows = await db
      .select({
        productId: productVariants.productId,
        size: productVariants.size,
        stock: productVariants.stock,
      })
      .from(productVariants)
      .orderBy(asc(productVariants.id));
    variantsByProduct = new Map();
    for (const v of vRows) {
      const list = variantsByProduct.get(v.productId) ?? [];
      list.push({ size: v.size, stock: v.stock });
      variantsByProduct.set(v.productId, list);
    }
  } catch {
    // Permite operar si la migración 0003 aún no se ha aplicado en esa base.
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
    <div className="min-h-screen">
      <header className="glass-surface border-b border-ink/15">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4">
          <p className="font-display text-2xl font-bold">
            EDNA <span className="text-olive">ATELIER</span>{" "}
            <span className="text-sm font-normal text-ink/75">Taller</span>
          </p>
          <div className="flex items-center gap-4 text-sm">
            <Link href="/" className="inline-flex min-h-11 items-center underline underline-offset-4">
              Ver tienda
            </Link>
            <form action={logoutAction}>
              <button className="min-h-11 rounded-md border border-ink/30 bg-white/75 px-4 py-1.5 font-semibold hover:bg-ink hover:text-white">
                Salir
              </button>
            </form>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-6xl space-y-10 px-4 py-8">
        {errorMessage && (
          <p
            role="alert"
            className="rounded-xl border border-red-800/30 bg-red-50 px-4 py-3 text-sm font-medium text-red-900"
          >
            {errorMessage}
          </p>
        )}

        <section className="grid gap-4 sm:grid-cols-3">
          {[
            ["Ingresos cobrados", formatPrice(Number.isFinite(totalRevenue) ? totalRevenue : 0)],
            ["Pedidos totales", String(stats.count)],
            ["Abiertos (pendiente / WhatsApp)", String(stats.pending)],
          ].map(([l, v]) => (
            <div key={l} className="glass-card rounded-xl p-5">
              <p className="text-sm text-ink/75">{l}</p>
              <p className="font-display mt-1 text-3xl font-bold">{v}</p>
            </div>
          ))}
        </section>

        <section>
          <div className="mb-4 flex flex-wrap items-end justify-between gap-4">
            <h2 className="font-display text-xl font-bold">
              Pedidos ({filteredTotal})
            </h2>
            <form method="GET" action="/admin" className="flex flex-wrap gap-2">
              {statusFilter && <input type="hidden" name="estado" value={statusFilter} />}
              <input
                name="q"
                defaultValue={queryFilter}
                placeholder="Buscar código, cliente o celular…"
                aria-label="Buscar pedidos"
                className="input !min-h-11 !w-64 !py-1.5 !text-sm"
              />
              <button className="btn-primary !px-4 !py-1.5 text-sm">Buscar</button>
              {(statusFilter || queryFilter) && (
                <Link href="/admin" className="btn-outline !px-3 !py-1.5 text-sm">
                  Limpiar
                </Link>
              )}
            </form>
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
                return (
                  <details key={o.id} className="glass-card rounded-xl p-4">
                    <summary className="flex min-h-11 cursor-pointer flex-wrap items-center gap-3 text-sm">
                      <span className="font-mono font-semibold">{o.code}</span>
                      <span>{o.customerName}</span>
                      <span className="text-ink/70">{o.createdAt.toLocaleString("es-CO")}</span>
                      <span className={`rounded-md px-2.5 py-0.5 text-xs font-semibold ${badge[o.status] ?? ""}`}>
                        {o.status}
                      </span>
                      <span className="ml-auto font-semibold">{formatPrice(o.total)}</span>
                    </summary>
                    <div className="mt-4 grid gap-4 border-t border-ink/10 pt-4 text-sm md:grid-cols-2">
                      <div>
                        <p className="font-medium">Cliente</p>
                        <p>
                          {o.email} {o.phone && `· ${o.phone}`}
                        </p>
                        <p>
                          {o.address}, {o.postalCode} · {o.city}
                        </p>
                        {o.notes && <p className="mt-1 italic text-ink/70">“{o.notes}”</p>}
                        <p className="mt-1 text-ink/70">Pago: {o.paymentMethod}</p>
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
                            <button className="btn-primary !px-4 !py-1.5">Actualizar</button>
                          </form>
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
                      </div>
                      <ul className="space-y-1">
                        {(itemsByOrder.get(o.id) ?? []).map((i) => (
                          <li key={i.id} className="flex justify-between">
                            <span>
                              {i.quantity}× {i.name} ({i.size}, {i.color})
                            </span>
                            <span>{formatPrice(i.price * i.quantity)}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </details>
                );
              })}
            </div>
          )}

          {totalPages > 1 && (
            <div className="mt-4 flex items-center justify-between text-sm">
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
            </div>
          )}
        </section>

        <section>
          <h2 className="font-display mb-3 text-xl font-bold">Inventario del taller (por talla)</h2>
          <div className="glass-card overflow-x-auto rounded-xl">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-ink/10 text-ink/75">
                <tr>
                  <th scope="col" className="p-3">
                    Prenda
                  </th>
                  <th scope="col" className="p-3">
                    Precio
                  </th>
                  <th scope="col" className="p-3">
                    Stock total y por talla
                  </th>
                </tr>
              </thead>
              <tbody>
                {allProducts.map((p) => {
                  const pVariants = variantsByProduct.get(p.id) ?? [];
                  return (
                    <tr key={p.id} className="border-b border-ink/10 align-top">
                      <td className="p-3">
                        <Link
                          href={`/producto/${p.slug}`}
                          className="inline-flex min-h-11 items-center font-medium hover:text-olive"
                        >
                          {p.name}
                        </Link>
                      </td>
                      <td className="p-3 whitespace-nowrap">{formatPrice(p.price)}</td>
                      <td className="p-3">
                        {pVariants.length > 0 ? (
                          <div className="space-y-2">
                            <p className="text-xs font-semibold text-ink/75">
                              Total acumulado: {p.stock} unidades
                            </p>
                            <div className="flex flex-wrap gap-2">
                              {p.sizes.map((sz) => {
                                const variantStock =
                                  pVariants.find((v) => v.size === sz)?.stock ?? 0;
                                return (
                                  <form
                                    key={sz}
                                    action={updateVariantStock}
                                    className="flex items-center gap-1 rounded-lg border border-ink/15 bg-white/70 px-2 py-1"
                                  >
                                    <input type="hidden" name="productId" value={p.id} />
                                    <input type="hidden" name="size" value={sz} />
                                    <span className="w-8 text-xs font-bold text-ink">{sz}</span>
                                    <input
                                      name="stock"
                                      type="number"
                                      min={0}
                                      max={1000000}
                                      defaultValue={variantStock}
                                      aria-label={`Stock de ${p.name} talla ${sz}`}
                                      className={`input !min-h-11 !w-16 !px-2 !py-1 !text-xs ${
                                        variantStock <= 2
                                          ? "!border-olive !bg-burgundy/25 font-semibold"
                                          : ""
                                      }`}
                                    />
                                    <button
                                      aria-label={`Guardar stock de ${p.name} talla ${sz}`}
                                      className="min-h-11 min-w-11 rounded border border-ink/30 bg-white px-2 text-xs font-semibold hover:bg-ink hover:text-white"
                                    >
                                      OK
                                    </button>
                                  </form>
                                );
                              })}
                            </div>
                          </div>
                        ) : (
                          <form action={updateProductStock} className="flex items-center gap-2">
                            <input type="hidden" name="id" value={p.id} />
                            <input
                              name="stock"
                              type="number"
                              min={0}
                              max={1000000}
                              defaultValue={p.stock}
                              aria-label={`Stock de ${p.name}`}
                              className={`input !w-24 !py-1.5 ${
                                p.stock <= 10 ? "!border-olive !bg-burgundy/25 font-semibold" : ""
                              }`}
                            />
                            <button
                              aria-label={`Guardar stock de ${p.name}`}
                              className="min-h-11 rounded-md border border-ink/30 bg-white/80 px-3 py-1 font-semibold hover:bg-ink hover:text-white"
                            >
                              Guardar
                            </button>
                          </form>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}
