import Link from "next/link";
import type { Metadata } from "next";
import { ProductCatalogRow } from "@/components/admin/ProductCatalogRow";
import { db } from "@/db";
import { getAdminCategories, getAdminProducts } from "@/lib/admin-catalog";
import { requireAdmin } from "@/lib/admin-auth";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Productos e inventario",
  robots: { index: false, follow: false },
};

const OK_MESSAGES: Record<string, string> = {
  deleted: "Prenda eliminada del catálogo.",
};

const ERROR_MESSAGES: Record<string, string> = {
  invalid_input: "Revisa los datos ingresados.",
  save_failed: "No se pudo completar la operación.",
};

export default async function AdminProductsPage({
  searchParams,
}: {
  searchParams?: Promise<{
    q?: string;
    categoria?: string;
    estado?: string;
    genero?: string;
    ok?: string;
    error?: string;
  }>;
}) {
  await requireAdmin();
  const sp = (await searchParams) ?? {};

  if (!db) {
    return (
      <div className="glass-surface mx-auto max-w-2xl rounded-xl p-8 text-center">
        <h1 className="font-display text-2xl font-bold">Modo sin base de datos</h1>
        <p className="mt-3 text-ink/75">
          Configura <code>DATABASE_URL</code> en <code>.env.local</code> para administrar el catálogo.
        </p>
      </div>
    );
  }

  const [allProducts, categories] = await Promise.all([getAdminProducts(), getAdminCategories()]);

  const q = (sp.q ?? "").trim().toLowerCase();
  const catFilter = (sp.categoria ?? "").trim();
  const stockFilter = (sp.estado ?? "").trim();
  const genderFilter = (sp.genero ?? "").trim();

  const filtered = allProducts.filter((p) => {
    if (catFilter && p.categorySlug !== catFilter) return false;
    if (genderFilter && p.gender !== genderFilter) return false;
    if (stockFilter === "agotado" && p.stock > 0) return false;
    if (stockFilter === "bajo" && (p.stock === 0 || p.stock > 5)) return false;
    if (stockFilter === "remate" && !(p.compareAtPrice && p.compareAtPrice > p.price)) return false;
    if (stockFilter === "destacado" && !p.featured) return false;
    if (q && !p.name.toLowerCase().includes(q) && !p.slug.toLowerCase().includes(q)) return false;
    return true;
  });

  const totalUnits = allProducts.reduce((sum, p) => sum + p.stock, 0);
  const lowStockCount = allProducts.filter((p) => p.stock > 0 && p.stock <= 5).length;
  const outOfStockCount = allProducts.filter((p) => p.stock === 0).length;
  const saleCount = allProducts.filter((p) => p.compareAtPrice && p.compareAtPrice > p.price).length;

  const okMessage = sp.ok && Object.hasOwn(OK_MESSAGES, sp.ok) ? OK_MESSAGES[sp.ok] : undefined;
  const errorMessage =
    sp.error && Object.hasOwn(ERROR_MESSAGES, sp.error) ? ERROR_MESSAGES[sp.error] : undefined;

  const filterHref = (
    patch: Partial<Record<"categoria" | "estado" | "genero" | "q", string | undefined>>,
  ) => {
    const params = new URLSearchParams();
    const merged: Record<string, string | undefined> = {
      q: q || undefined,
      categoria: catFilter || undefined,
      estado: stockFilter || undefined,
      genero: genderFilter || undefined,
      ...patch,
    };
    for (const [k, v] of Object.entries(merged)) {
      if (v) params.set(k, v);
    }
    const qs = params.toString();
    return qs ? `/admin/productos?${qs}` : "/admin/productos";
  };

  return (
    <div className="space-y-6">
      {okMessage && (
        <p role="status" className="rounded-xl border border-olive/40 bg-white/90 px-4 py-3 text-sm font-semibold text-olive">
          ✓ {okMessage}
        </p>
      )}
      {errorMessage && (
        <p role="alert" className="rounded-xl border border-red-800/35 bg-red-50 px-4 py-3 text-sm font-semibold text-red-900">
          {errorMessage}
        </p>
      )}

      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-ink">
            Catálogo e inventario ({filtered.length} de {allProducts.length})
          </h1>
          <p className="text-sm text-ink/75">
            Ajusta cantidades por talla, precios, remates o edita cualquier prenda del taller.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <a href="/api/admin/export?tipo=inventory" className="btn-outline !px-3.5 !py-2 text-xs sm:text-sm">
            Exportar inventario CSV
          </a>
          <Link href="/admin/productos/nuevo" className="btn-primary !px-4 !py-2 text-xs sm:text-sm">
            + Crear prenda
          </Link>
        </div>
      </div>

      <section aria-label="Resumen de inventario" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          ["Unidades totales en taller", String(totalUnits)],
          ["Stock bajo (1–5 uds)", String(lowStockCount)],
          ["Prendas agotadas", String(outOfStockCount)],
          ["Prendas en remate", String(saleCount)],
        ].map(([label, val]) => (
          <div key={label} className="glass-card rounded-xl p-4">
            <p className="text-xs text-ink/75">{label}</p>
            <p className="font-display mt-1 text-2xl font-bold text-ink">{val}</p>
          </div>
        ))}
      </section>

      <section className="glass-surface space-y-3 rounded-xl p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <form method="GET" action="/admin/productos" className="flex flex-wrap gap-2">
            {catFilter && <input type="hidden" name="categoria" value={catFilter} />}
            {stockFilter && <input type="hidden" name="estado" value={stockFilter} />}
            {genderFilter && <input type="hidden" name="genero" value={genderFilter} />}
            <input
              name="q"
              defaultValue={sp.q ?? ""}
              placeholder="Buscar prenda o slug…"
              aria-label="Buscar prendas en inventario"
              className="input !min-h-11 w-full sm:!w-64 !py-1.5 !text-sm"
            />
            <button type="submit" className="btn-primary !px-4 !py-1.5 text-sm">
              Buscar
            </button>
            {(q || catFilter || stockFilter || genderFilter) && (
              <Link href="/admin/productos" className="btn-outline !px-3 !py-1.5 text-sm">
                Limpiar
              </Link>
            )}
          </form>

          <div className="flex flex-wrap gap-2">
            {[
              ["", "Todos"],
              ["bajo", "Stock bajo"],
              ["agotado", "Agotados"],
              ["remate", "Remates"],
              ["destacado", "Destacados"],
            ].map(([val, label]) => {
              const active = stockFilter === val;
              return (
                <Link
                  key={label}
                  href={filterHref({ estado: val || undefined })}
                  aria-current={active ? "true" : undefined}
                  className={`inline-flex min-h-11 items-center rounded-md border px-3 py-1.5 text-xs font-semibold ${
                    active
                      ? "border-ink bg-burgundy text-white"
                      : "border-ink/20 bg-white/80 text-ink hover:border-ink"
                  }`}
                >
                  {label}
                </Link>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 border-t border-ink/10 pt-3">
          <span className="text-xs font-medium text-ink/75">Categoría:</span>
          <Link
            href={filterHref({ categoria: undefined })}
            aria-current={!catFilter ? "true" : undefined}
            className={`inline-flex min-h-11 items-center rounded-md border px-2.5 py-1 text-xs font-semibold ${
              !catFilter
                ? "border-ink bg-burgundy text-white"
                : "border-ink/20 bg-white/75 text-ink hover:border-ink"
            }`}
          >
            Todas
          </Link>
          {categories.map((cat) => (
            <Link
              key={cat.id}
              href={filterHref({ categoria: cat.slug })}
              aria-current={catFilter === cat.slug ? "true" : undefined}
              className={`inline-flex min-h-11 items-center rounded-md border px-2.5 py-1 text-xs font-semibold ${
                catFilter === cat.slug
                  ? "border-ink bg-burgundy text-white"
                  : "border-ink/20 bg-white/75 text-ink hover:border-ink"
              }`}
            >
              {cat.name}
            </Link>
          ))}

          <span className="ml-2 text-xs font-medium text-ink/75">Género:</span>
          {["", "mujer", "hombre", "unisex"].map((g) => (
            <Link
              key={g || "todos"}
              href={filterHref({ genero: g || undefined })}
              aria-current={genderFilter === g ? "true" : undefined}
              className={`inline-flex min-h-11 items-center rounded-md border px-2.5 py-1 text-xs font-semibold capitalize ${
                genderFilter === g
                  ? "border-ink bg-burgundy text-white"
                  : "border-ink/20 bg-white/75 text-ink hover:border-ink"
              }`}
            >
              {g || "Todos"}
            </Link>
          ))}
        </div>
      </section>

      {filtered.length === 0 ? (
        <div className="glass-card rounded-xl p-8 text-center">
          <p className="text-ink/80">No hay prendas que coincidan con estos filtros.</p>
          <div className="mt-4 flex justify-center gap-3">
            <Link href="/admin/productos" className="btn-outline">
              Ver todas
            </Link>
            <Link href="/admin/productos/nuevo" className="btn-primary">
              + Crear prenda
            </Link>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((product) => (
            <ProductCatalogRow key={product.id} product={product} />
          ))}
        </div>
      )}
    </div>
  );
}
