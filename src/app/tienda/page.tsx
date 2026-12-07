import Link from "next/link";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { JsonLd } from "@/components/JsonLd";
import { ProductCard } from "@/components/ProductCard";
import { getCategories, searchProducts } from "@/lib/catalog";
import { parseShopSearchParams, type ShopSearchInput } from "@/lib/catalog-params";
import { getSiteUrl } from "@/lib/site";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<ShopSearchInput>;
}): Promise<Metadata> {
  const sp = await searchParams;
  const { rawCategory, category, sale, hasSaleParam, q, sort, gender, hasRepeatedFilter } =
    parseShopSearchParams(sp);

  const categories = await getCategories();
  const categoryItem = categories.find((item) => item.slug === category);
  const categoryName = categoryItem?.name ?? "";
  const categoryExists = Boolean(categoryItem);

  const label = q
    ? `Buscar "${q}"`
    : sale
      ? categoryItem
        ? `Ofertas imperdibles de ${categoryItem.name} en Fontibón`
        : "Ofertas imperdibles de Pijamas y Buzos en Fontibón"
      : categoryExists
        ? `${categoryName} en Bogotá al Detal y Mayor`
        : "Catálogo de Pijamas, Buzos y Chaquetas en Bogotá";

  const description = sale
    ? categoryItem
      ? `Ofertas imperdibles de ${categoryName.toLowerCase()} de EDNA ATELIER en Fontibón, Bogotá. Compra por unidad o al por mayor.`
      : "Ofertas imperdibles directas de taller EDNA ATELIER en Fontibón, Bogotá. Pijamas y buzos con descuento por unidad o al por mayor."
    : categoryExists
      ? category === "buzos"
        ? "Compra buzos y hoodies confeccionados en Fontibón, Bogotá al detal y por mayor en EDNA ATELIER. Envíos por WhatsApp a toda Colombia."
        : `Compra ${categoryName.toLowerCase()} confeccionadas en Fontibón, Bogotá al detal y por mayor en EDNA ATELIER. Envíos por WhatsApp a toda Colombia.`
      : "Catálogo completo de pijamas, buzos perchados, hoodies y chaquetas de EDNA ATELIER en Fontibón, Bogotá.";

  const canonical = categoryItem
    ? `/tienda?categoria=${encodeURIComponent(categoryItem.slug)}`
    : sale
      ? "/tienda?ofertas=1"
      : "/tienda";
  const isBaseCatalog = !category && !sale && !hasSaleParam && !gender && !q && !sort;
  const isCategoryLanding =
    categoryExists && rawCategory === category && !sale && !gender && !q && !sort && !hasRepeatedFilter;
  const isSaleLanding = sale && !category && !gender && !q && !sort && !hasRepeatedFilter;
  const isIndexableLanding = isBaseCatalog || isCategoryLanding || isSaleLanding;

  return {
    title: label,
    description,
    alternates: { canonical },
    robots: isIndexableLanding ? { index: true, follow: true } : { index: false, follow: true },
    openGraph: {
      title: `${label} · EDNA ATELIER`,
      description,
      url: canonical,
    },
  };
}

export default async function ShopPage({
  searchParams,
}: {
  searchParams: Promise<ShopSearchInput>;
}) {
  const [sp, requestHeaders] = await Promise.all([searchParams, headers()]);
  const nonce = requestHeaders.get("x-nonce") ?? undefined;
  const parsed = parseShopSearchParams(sp);

  const filters = {
    category: parsed.category,
    gender: parsed.gender,
    q: parsed.q,
    sort: parsed.sort,
    sale: parsed.sale,
  };

  const [categories, items] = await Promise.all([getCategories(), searchProducts(filters)]);

  const href = (patch: Partial<Record<string, string | undefined>>) => {
    const params = new URLSearchParams();
    const merged: Record<string, string | undefined> = {
      categoria: filters.category,
      genero: filters.gender,
      q: filters.q,
      orden: filters.sort,
      ofertas: filters.sale ? "1" : undefined,
      ...patch,
    };
    for (const [k, v] of Object.entries(merged)) if (v) params.set(k, v);
    const s = params.toString();
    return s ? `/tienda?${s}` : "/tienda";
  };

  const chip = (active: boolean) =>
    `inline-flex min-h-11 shrink-0 items-center rounded-md border px-4 py-2 text-sm font-semibold transition ${
      active
        ? "border-ink bg-burgundy text-white shadow-sm"
        : "border-ink/20 bg-white/75 text-ink backdrop-blur-md hover:-translate-y-0.5 hover:border-ink"
    }`;

  const activeCat = categories.find((c) => c.slug === filters.category);
  const hasActiveFilters = Boolean(filters.category || filters.gender || filters.q || filters.sale || filters.sort);
  const title = filters.q
    ? `Resultados para "${filters.q}"`
    : filters.sale
      ? "Ofertas imperdibles del taller"
      : (activeCat?.name ?? "Catálogo EDNA ATELIER");

  const siteUrl = getSiteUrl();
  const collectionUrl = activeCat
    ? `${siteUrl}/tienda?categoria=${encodeURIComponent(activeCat.slug)}`
    : filters.sale
      ? `${siteUrl}/tienda?ofertas=1`
      : `${siteUrl}/tienda`;

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "CollectionPage",
        name: title,
        url: collectionUrl,
        description:
          activeCat?.description ??
          "Catálogo de pijamas, buzos y chaquetas confeccionadas en Bogotá por EDNA ATELIER.",
        isPartOf: { "@id": `${siteUrl}/#website` },
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Inicio", item: siteUrl },
          { "@type": "ListItem", position: 2, name: title, item: collectionUrl },
        ],
      },
    ],
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-10">
      <JsonLd nonce={nonce} data={jsonLd} />

      <div>
        <p className="text-xs font-semibold uppercase tracking-widest text-olive">
          Taller Bogotá · Ventas al detal y mayor
        </p>
        <h1 className="font-display mt-1 text-3xl font-bold text-ink sm:text-4xl">{title}</h1>
        <p className="mt-1 text-ink/80">
          {activeCat?.description ??
            "Prendas confeccionadas en Bogotá con despacho rápido por WhatsApp."}
        </p>
      </div>

      <div className="glass-surface mt-6 flex flex-col gap-4 rounded-xl p-4">
        <div
          role="group"
          aria-label="Filtrar por categoría"
          className="flex gap-2 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible sm:pb-0"
        >
          <Link
            href={href({ categoria: undefined, ofertas: undefined })}
            className={chip(!filters.category && !filters.sale)}
            aria-current={!filters.category && !filters.sale ? "true" : undefined}
          >
            Todas
          </Link>
          {categories.map((c) => (
            <Link
              key={c.id}
              href={href({ categoria: c.slug })}
              className={chip(filters.category === c.slug)}
              aria-current={filters.category === c.slug ? "true" : undefined}
            >
              {c.name}
            </Link>
          ))}
          <Link
            href={href({ ofertas: filters.sale ? undefined : "1" })}
            className={chip(filters.sale)}
            aria-current={filters.sale ? "true" : undefined}
          >
            Ofertas imperdibles
          </Link>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-ink/10 pt-3">
          <div role="group" aria-label="Filtrar por género" className="flex flex-wrap gap-2">
            <Link
              href={href({ genero: undefined })}
              className={chip(!filters.gender)}
              aria-current={!filters.gender ? "true" : undefined}
            >
              Todos
            </Link>
            <Link
              href={href({ genero: "mujer" })}
              className={chip(filters.gender === "mujer")}
              aria-current={filters.gender === "mujer" ? "true" : undefined}
            >
              Mujer
            </Link>
            <Link
              href={href({ genero: "hombre" })}
              className={chip(filters.gender === "hombre")}
              aria-current={filters.gender === "hombre" ? "true" : undefined}
            >
              Hombre
            </Link>
            <Link
              href={href({ genero: "unisex" })}
              className={chip(filters.gender === "unisex")}
              aria-current={filters.gender === "unisex" ? "true" : undefined}
            >
              Unisex
            </Link>
          </div>
          <div
            role="group"
            aria-label="Ordenar prendas"
            className="flex flex-wrap items-center gap-3 text-sm"
          >
            <span className="text-ink/75">Ordenar:</span>
            {[
              ["", "Destacados"],
              ["novedades", "Novedades"],
              ["precio-asc", "Precio: menor a mayor"],
              ["precio-desc", "Precio: mayor a menor"],
            ].map(([v, l]) => (
              <Link
                key={v}
                href={href({ orden: v || undefined })}
                aria-current={(filters.sort ?? "") === v ? "true" : undefined}
                className={`inline-flex min-h-11 items-center underline-offset-4 ${
                  (filters.sort ?? "") === v
                    ? "font-semibold text-olive underline"
                    : "text-ink/75 hover:text-olive hover:underline"
                }`}
              >
                {l}
              </Link>
            ))}
          </div>
        </div>
      </div>

      <h2 className="sr-only">Prendas del catálogo: {title}</h2>
      <div className="mt-5 flex flex-wrap items-center justify-between gap-2 text-sm">
        <p className="font-medium text-ink/75">{items.length} prendas disponibles</p>
        {hasActiveFilters && (
          <Link
            href="/tienda"
            className="inline-flex min-h-11 items-center font-semibold text-olive underline underline-offset-4 hover:text-ink"
          >
            Limpiar filtros
          </Link>
        )}
      </div>

      {items.length === 0 ? (
        <div className="glass-card mt-6 rounded-xl py-20 text-center">
          <p className="text-lg text-ink">No encontramos prendas con esos filtros.</p>
          <Link href="/tienda" className="btn-primary mt-6">
            Ver todo el catálogo
          </Link>
        </div>
      ) : (
        <div className="mt-5 grid grid-cols-2 gap-3 sm:gap-5 md:grid-cols-3 lg:grid-cols-4">
          {items.map((p, index) => (
            <ProductCard key={p.id} product={p} priority={index < 2} />
          ))}
        </div>
      )}
    </div>
  );
}
