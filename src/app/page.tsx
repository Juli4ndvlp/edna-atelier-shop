import Image from "next/image";
import Link from "next/link";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { JsonLd } from "@/components/JsonLd";
import { ProductCard } from "@/components/ProductCard";
import { getCategories, getFeaturedProducts, getNewProducts } from "@/lib/catalog";
import { LOOKBOOK_VIDEOS } from "@/lib/media";
import { AutoPlayVideo } from "@/components/AutoPlayVideo";
import { HeroSlideshow, type HeroSlide } from "@/components/HeroSlideshow";
import {
  absoluteUrl,
  CONTACT_EMAIL,
  SITE_DESCRIPTION,
  SITE_NAME,
  STORE_PHONE_E164,
  getSiteUrl,
} from "@/lib/site";
import { buildSafeWhatsAppUrl, formatWholesaleWhatsAppMessage } from "@/lib/whatsapp";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: `${SITE_NAME} · Pijamas, Buzos y Ofertas Imperdibles en Fontibón`,
  description: SITE_DESCRIPTION,
  alternates: { canonical: "/" },
  openGraph: {
    url: "/",
    title: `${SITE_NAME} · Ofertas Imperdibles de Pijamas y Buzos en Fontibón, Bogotá`,
    description: SITE_DESCRIPTION,
    images: [{ url: "/opengraph-image", width: 1200, height: 630, alt: `${SITE_NAME} - Pijamas, buzos y ofertas imperdibles en Fontibón, Bogotá` }],
  },
  twitter: {
    card: "summary_large_image",
    title: `${SITE_NAME} · Ofertas Imperdibles de Pijamas y Buzos en Fontibón, Bogotá`,
    description: SITE_DESCRIPTION,
    images: ["/twitter-image"],
  },
};

const HERO = "/collections/pijama-botanica-azul-modelo.webp";

const HERO_SLIDES: HeroSlide[] = [
  {
    src: HERO,
    alt: "Modelo con pijama de satín Botánica Azul de EDNA ATELIER",
    label: "Pijama Satín Botánica Azul",
    detail: "Pijamas en satín",
    href: "/tienda?categoria=pijamas",
  },
  {
    src: "/collections/pijama-botanica-coral-modelo.webp",
    alt: "Modelo con pijama de satín Botánica Coral de EDNA ATELIER",
    label: "Pijama Satín Botánica Coral",
    detail: "Pijamas en satín",
    href: "/tienda?categoria=pijamas",
  },
  {
    src: "/collections/buzo-hoodie-verde-modelo.webp",
    alt: "Modelo con buzo perchado verde de EDNA ATELIER",
    label: "Buzo Perchado Verde Bosque",
    detail: "Buzos perchados",
    href: "/tienda?categoria=buzos",
  },
  {
    src: "/collections/pijama-satin-encaje-modelo.webp",
    alt: "Modelo con pijama de satín y encaje de EDNA ATELIER",
    label: "Pijama Satín y Encaje",
    detail: "Pijamas en satín",
    href: "/tienda?categoria=pijamas",
  },
  {
    src: "/collections/sudadera-rosa-mujer-atelier.webp",
    alt: "Modelo con sudadera clásica rosa de EDNA ATELIER",
    label: "Sudadera Clásica Rosa",
    detail: "Buzos y sudaderas",
    href: "/tienda?categoria=buzos",
  },
  {
    src: "/collections/chaqueta-negra-urbana-modelo.webp",
    alt: "Modelo con chaqueta bomber urbana negra de EDNA ATELIER",
    label: "Chaqueta Bomber Urbana",
    detail: "Chaquetas",
    href: "/tienda?categoria=chaquetas",
  },
];

const BANNER = "/collections/trio-pijamas-atelier.webp";
const BANNER_ALT = "Ofertas imperdibles de pijamas y buzos confeccionados en Fontibón, Bogotá";

export default async function HomePage() {
  const [requestHeaders, categories, featured, news] = await Promise.all([
    headers(),
    getCategories(),
    getFeaturedProducts(8),
    getNewProducts(4),
  ]);
  const nonce = requestHeaders.get("x-nonce") ?? undefined;
  const wholesaleWhatsAppUrl = buildSafeWhatsAppUrl(formatWholesaleWhatsAppMessage());

  const siteUrl = getSiteUrl();
  const orgJsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "ClothingStore",
        "@id": `${siteUrl}/#store`,
        name: SITE_NAME,
        url: siteUrl,
        image: absoluteUrl(HERO),
        description: SITE_DESCRIPTION,
        email: CONTACT_EMAIL,
        telephone: STORE_PHONE_E164,
        priceRange: "$$",
        address: {
          "@type": "PostalAddress",
          addressLocality: "Bogotá",
          addressRegion: "Cundinamarca",
          streetAddress: "Fontibón, Bogotá",
          addressCountry: "CO",
        },
        geo: {
          "@type": "GeoCoordinates",
          latitude: 4.6799,
          longitude: -74.1248,
        },
        openingHoursSpecification: [
          {
            "@type": "OpeningHoursSpecification",
            dayOfWeek: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"],
            opens: "08:00",
            closes: "18:00",
          },
        ],
        areaServed: ["Bogotá", "Fontibón", "Cundinamarca", "Colombia"],
      },
      {
        "@type": "WebSite",
        "@id": `${siteUrl}/#website`,
        name: SITE_NAME,
        url: siteUrl,
        potentialAction: {
          "@type": "SearchAction",
          target: `${siteUrl}/tienda?q={search_term_string}`,
          "query-input": "required name=search_term_string",
        },
      },
    ],
  };

  return (
    <>
      <JsonLd nonce={nonce} data={orgJsonLd} />

      {/* HERO */}
      <section className="relative overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -left-24 -top-12 h-80 w-80 rounded-full bg-burgundy/20 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-16 right-0 h-96 w-96 rounded-full bg-ink/10 blur-3xl"
        />

        <div className="relative mx-auto grid max-w-7xl items-center gap-8 px-4 pb-10 pt-2 sm:px-6 md:grid-cols-2 md:gap-12 md:py-14 lg:gap-16">
          <div className="order-2 md:order-1">
            <span className="glass-pill inline-flex items-center gap-2 rounded-md px-3.5 py-1.5 text-xs font-semibold uppercase tracking-[0.16em] text-olive">
              Taller y confección en Fontibón · Bogotá
            </span>
            <h1 className="font-display mt-5 text-[2.65rem] font-bold leading-[1.02] text-ink sm:text-6xl lg:text-7xl">
              Directo del taller a tu descanso
            </h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-ink/85 sm:text-lg">
              Pijamas en satín, buzos en perchado térmico y chaquetas hechos en Fontibón, Bogotá.{" "}
              <strong className="font-semibold text-ink">Precios de taller, sin intermediarios</strong>,
              ofertas imperdibles por curvas limitadas y pedido directo por WhatsApp al detal o por
              mayor.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
              <Link href="/tienda?ofertas=1" className="btn-primary w-full justify-center sm:w-auto">
                Ver ofertas imperdibles
              </Link>
              <Link href="/tienda" className="btn-outline w-full justify-center sm:w-auto">
                Ver catálogo completo
              </Link>
            </div>
            <div className="mt-6 flex flex-wrap gap-2 text-xs font-medium text-ink/85">
              <span className="glass-pill rounded-md px-3 py-1.5">Envío gratis desde $180.000</span>
              <span className="glass-pill rounded-md px-3 py-1.5">Despachos el mismo día en Bogotá</span>
              <span className="glass-pill rounded-md px-3 py-1.5">Mayoristas desde 6 prendas</span>
            </div>
          </div>

          <div className="relative order-1 md:order-2 md:ml-auto md:w-full md:max-w-[26rem] min-[1600px]:max-w-lg">
            <HeroSlideshow slides={HERO_SLIDES} />
          </div>
        </div>
      </section>

      {/* BENEFICIOS Y ASOCIACIONES LOCALES */}
      <section aria-labelledby="beneficios-heading" className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
        <h2 id="beneficios-heading" className="sr-only">
          Ventajas de comprar directo en taller EDNA ATELIER
        </h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            ["🪡", "Taller en Fontibón", "Confección propia en Bogotá, sin intermediarios"],
            ["🏷️", "Ofertas imperdibles", "Curvas de taller con descuento, hasta agotar"],
            ["💬", "Pedido por WhatsApp", "Orden clara con talla, color y envío"],
            ["🚚", "Envíos a toda Colombia", "Contraentrega en Bogotá y despacho nacional"],
          ].map(([icon, title, text]) => (
            <div key={title} className="glass-card glass-interactive flex items-start gap-3 rounded-xl p-4">
              <span className="text-2xl" aria-hidden="true">
                {icon}
              </span>
              <div>
                <p className="font-semibold text-ink">{title}</p>
                <p className="text-sm text-ink/75">{text}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* CATEGORÍAS */}
      <section className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-olive">
              Hecho en Bogotá
            </p>
            <h2 className="font-display mt-1 text-3xl font-bold text-ink">Compra por línea</h2>
          </div>
          {wholesaleWhatsAppUrl ? (
            <a
              href={wholesaleWhatsAppUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center text-sm font-semibold text-olive underline underline-offset-4 hover:text-ink"
            >
              Cotizar al por mayor →
            </a>
          ) : (
            <span className="inline-flex min-h-11 items-center text-sm font-semibold text-olive">
              WhatsApp mayorista pendiente de configurar
            </span>
          )}
        </div>

        <div className="mt-6 -mx-4 flex snap-x snap-mandatory gap-4 overflow-x-auto overscroll-x-contain px-4 pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:mx-0 sm:grid sm:grid-cols-3 sm:overflow-visible sm:px-0 sm:pb-0">
          {categories.map((c) => (
            <Link
              key={c.id}
              href={`/tienda?categoria=${c.slug}`}
              className="group relative block aspect-[4/5] w-[72vw] max-w-[300px] shrink-0 snap-start overflow-hidden rounded-xl bg-surface-muted shadow-md transition duration-300 hover:-translate-y-1 focus-visible:outline-olive focus-visible:ring-2 focus-visible:ring-ink sm:w-auto sm:max-w-none"
            >
              {c.image && (
                <Image
                  src={c.image}
                  alt={`${c.name} en Bogotá | EDNA ATELIER`}
                  fill
                  sizes="(max-width: 640px) 94vw, 32vw"
                  className="object-cover transition duration-500 group-hover:scale-105"
                />
              )}
              <div className="glass-dark absolute inset-x-3 bottom-3 rounded-lg p-4 text-white sm:p-5">
                <h3 className="font-display text-2xl font-bold sm:text-3xl">{c.name}</h3>
                <p className="mt-1 line-clamp-2 text-sm text-white/90">{c.description}</p>
                <span className="mt-2.5 inline-block text-sm font-semibold text-brass-light underline underline-offset-4 group-hover:text-white">
                  Explorar →
                </span>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* DESTACADOS */}
      <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
        <div className="flex items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-olive">
              Favoritos del taller
            </p>
            <h2 className="font-display mt-1 text-2xl font-bold text-ink sm:text-3xl">
              Pijamas y buzos más pedidos
            </h2>
          </div>
          <Link
            href="/tienda"
            className="min-h-11 inline-flex items-center text-sm font-semibold text-ink underline underline-offset-4 hover:text-olive"
          >
            Ver todo
          </Link>
        </div>
        <div className="mt-6 grid grid-cols-2 gap-3 sm:gap-5 md:grid-cols-3 xl:grid-cols-4">
          {featured.map((p) => (
            <ProductCard key={p.id} product={p} />
          ))}
        </div>
      </section>

      {/* LOOKBOOK EN VIDEO */}
      <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-olive">
              Prendas en movimiento · Bogotá
            </p>
            <h2 className="font-display mt-1 text-2xl font-bold text-ink sm:text-3xl">
              Lookbook en video EDNA ATELIER
            </h2>
          </div>
          <Link
            href="/tienda"
            className="inline-flex min-h-11 items-center text-sm font-semibold text-ink underline underline-offset-4 hover:text-olive"
          >
            Explorar colección →
          </Link>
        </div>

        <div className="mt-6 -mx-4 flex snap-x snap-mandatory gap-4 overflow-x-auto overscroll-x-contain px-4 pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 sm:pb-0 lg:grid-cols-4">
          {LOOKBOOK_VIDEOS.map((item) => (
            <article
              key={item.id}
              className="glass-card glass-interactive flex w-[76vw] max-w-[300px] shrink-0 snap-start flex-col overflow-hidden rounded-xl p-2.5 sm:w-auto sm:max-w-none"
            >
              <div className="relative aspect-[3/4] overflow-hidden rounded-lg bg-ink">
                <AutoPlayVideo
                  src={item.src}
                  poster={item.poster}
                  ariaLabel={`${item.title}. ${item.subtitle}`}
                  className="h-full w-full object-cover"
                />
              </div>
              <div className="flex flex-1 flex-col justify-between px-1 pb-1 pt-3">
                <div>
                  <span className="inline-block rounded border border-ink bg-burgundy px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider text-white">
                    {item.tag}
                  </span>
                  <h3 className="font-display mt-2 text-lg font-bold text-ink">{item.title}</h3>
                  <p className="mt-1 text-xs leading-relaxed text-ink/75">{item.subtitle}</p>
                </div>
                <Link
                  href={item.href}
                  className="mt-3 inline-flex min-h-11 items-center text-xs font-semibold uppercase tracking-wider text-olive underline underline-offset-4 hover:text-ink"
                >
                  {item.cta} →
                </Link>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* BANNER OFERTAS IMPERDIBLES */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="relative overflow-hidden rounded-xl shadow-lg">
          <Image
            src={BANNER}
            alt={BANNER_ALT}
            fill
            sizes="(max-width: 1280px) 95vw, 1232px"
            loading="lazy"
            className="object-cover"
          />
          <div className="relative z-10 flex min-h-[22rem] items-center bg-ink/40 p-4 sm:min-h-96 sm:p-10">
            <div className="glass-dark max-w-lg rounded-xl p-5 text-white sm:p-8">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brass-light">
                Ofertas imperdibles · Taller en Fontibón
              </p>
              <h2 className="font-display mt-2 text-[1.7rem] font-bold leading-tight sm:text-4xl">
                Hasta -33% directo del taller
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-white/90">
                Curvas limitadas de pijamas en satín, buzos perchados y chaquetas térmicas, a precios
                de taller y sin intermediarios. Pide por unidad o arma tu surtido mayorista por
                WhatsApp.
              </p>
              <div className="mt-6 flex flex-wrap gap-3">
                <Link href="/tienda?ofertas=1" className="btn-primary !border-white/40">
                  Ver ofertas imperdibles
                </Link>
                {wholesaleWhatsAppUrl ? (
                  <a
                    href={wholesaleWhatsAppUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-whatsapp !border-brass-light/70"
                  >
                    Lista mayorista WhatsApp
                  </a>
                ) : (
                  <span className="inline-flex min-h-11 items-center rounded-md border border-brass-light/60 px-3.5 text-xs font-semibold text-brass-light">
                    WhatsApp mayorista pendiente
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* NOVEDADES */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6">
        <h2 className="font-display text-2xl font-bold text-ink sm:text-3xl">Recién salidas del taller</h2>
        <div className="mt-6 grid grid-cols-2 gap-3 sm:gap-5 md:grid-cols-3 xl:grid-cols-4">
          {news.map((p) => (
            <ProductCard key={p.id} product={p} />
          ))}
        </div>
      </section>
    </>
  );
}
