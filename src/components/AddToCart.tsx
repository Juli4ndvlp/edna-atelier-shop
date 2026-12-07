"use client";

import Link from "next/link";
import { useState } from "react";
import { WhatsAppIcon } from "@/components/icons/WhatsAppIcon";
import type { ColorOption } from "@/db/schema";
import type { ProductVariantItem } from "@/lib/catalog";
import { cartActions } from "@/lib/cart";
import { trackGa4Event } from "@/lib/analytics";
import {
  FREE_SHIPPING_THRESHOLD,
  WHOLESALE_MIN_UNITS,
  formatPrice,
  quoteOrderLines,
} from "@/lib/format";
import { getSiteUrl } from "@/lib/site";
import {
  buildSafeWhatsAppUrl,
  formatProductWhatsAppMessage,
  formatWholesaleWhatsAppMessage,
} from "@/lib/whatsapp";

type Props = {
  product: {
    id: number;
    slug: string;
    name: string;
    categorySlug?: string;
    price: number;
    image: string;
    sizes: string[];
    colors: ColorOption[];
    stock: number;
    variants?: ProductVariantItem[];
  };
};

const SIZE_GUIDE_PIJAMAS = [
  ["XS", "80-86 cm", "86-92 cm", "45-53 kg"],
  ["S", "86-92 cm", "92-98 cm", "53-60 kg"],
  ["M", "92-98 cm", "98-104 cm", "60-68 kg"],
  ["L", "98-106 cm", "104-112 cm", "68-77 kg"],
  ["XL", "106-114 cm", "112-120 cm", "77-88 kg"],
];

const SIZE_GUIDE_BUZOS = [
  ["XS", "88-94 cm", "66 cm", "50-58 kg"],
  ["S", "94-100 cm", "68 cm", "58-66 kg"],
  ["M", "100-106 cm", "70 cm", "66-75 kg"],
  ["L", "106-114 cm", "72 cm", "75-85 kg"],
  ["XL", "114-122 cm", "74 cm", "85-95 kg"],
  ["XXL", "122-130 cm", "76 cm", "95-108 kg"],
];

export function AddToCart({ product }: Props) {
  const [size, setSize] = useState<string | null>(null);
  const [color, setColor] = useState<string>(product.colors[0]?.name ?? "");
  const [qty, setQty] = useState(1);
  const [error, setError] = useState("");
  const [added, setAdded] = useState(false);

  const variantMap = new Map(
    (product.variants ?? []).map((v) => [v.size, v.stock]),
  );
  const getSizeStock = (targetSize: string) =>
    variantMap.size > 0 ? (variantMap.get(targetSize) ?? 0) : product.stock;

  const totalVariantStock =
    variantMap.size > 0
      ? product.sizes.reduce((sum, s) => sum + getSizeStock(s), 0)
      : product.stock;
  const soldOut = product.stock === 0 || totalVariantStock === 0;
  const selectedSizeStock = size ? Math.min(product.stock, getSizeStock(size)) : product.stock;
  const maxQty = Math.max(1, Math.min(20, selectedSizeStock));

  const quote = quoteOrderLines([
    { productId: product.id, unitPrice: product.price, quantity: qty },
  ]);
  const unitEffectivePrice = quote.lines[0]?.unitPrice ?? product.price;
  const missingFreeShipping = Math.max(0, FREE_SHIPPING_THRESHOLD - quote.subtotal);
  const sizeGuideRows = product.categorySlug === "pijamas" ? SIZE_GUIDE_PIJAMAS : SIZE_GUIDE_BUZOS;
  const isPijamasGuide = product.categorySlug === "pijamas";

  function add() {
    if (!size) {
      setError("Selecciona una talla para continuar");
      return;
    }
    if (selectedSizeStock === 0) {
      setError(`La talla ${size} está agotada en este momento`);
      return;
    }
    setError("");
    cartActions.add({
      productId: product.id,
      slug: product.slug,
      name: product.name,
      image: product.image,
      // Guarda el precio de lista: el descuento mayorista se aplica una sola vez al cotizar.
      price: product.price,
      size,
      color,
      quantity: Math.min(qty, selectedSizeStock),
    });
    trackGa4Event("add_to_cart");
    setAdded(true);
    setTimeout(() => setAdded(false), 3500);
  }

  const productWhatsAppUrl = size
    ? buildSafeWhatsAppUrl(
        formatProductWhatsAppMessage({
          name: product.name,
          slug: product.slug,
          size,
          color,
          quantity: qty,
          price: unitEffectivePrice,
          origin: getSiteUrl(),
        }),
      )
    : buildSafeWhatsAppUrl("preview");

  const wholesaleWhatsAppUrl = buildSafeWhatsAppUrl(formatWholesaleWhatsAppMessage());
  const whatsappMissing = productWhatsAppUrl === null;

  function validateWhatsAppClick(e: React.MouseEvent<HTMLAnchorElement>) {
    if (!size || selectedSizeStock === 0) {
      e.preventDefault();
      setError(
        !size
          ? "Selecciona una talla antes de enviar el pedido por WhatsApp"
          : `La talla ${size} está agotada`,
      );
      return;
    }
    setError("");
  }

  return (
    <div className="glass-card mt-6 space-y-6 rounded-xl p-5 sm:p-6">
      <div>
        <p className="text-sm font-semibold text-ink">
          Color: <span className="font-normal text-ink/75">{color}</span>
        </p>
        <div className="mt-2.5 flex flex-wrap gap-2.5">
          {product.colors.map((c) => (
            <button
              key={c.name}
              type="button"
              title={c.name}
              aria-label={`Color ${c.name}`}
              aria-pressed={color === c.name}
              onClick={() => setColor(c.name)}
              className={`h-11 w-11 rounded-full border-2 transition ${
                color === c.name
                  ? "scale-105 border-ink ring-2 ring-olive ring-offset-2 ring-offset-white"
                  : "border-ink/45 hover:scale-105 hover:border-ink"
              }`}
              style={{ background: c.hex }}
            />
          ))}
        </div>
      </div>

      <div className={error ? "rounded-lg ring-2 ring-burgundy-deep ring-offset-4 ring-offset-white" : undefined}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-semibold text-ink">
            Talla{" "}
            {size && (
              <span className="font-normal text-ink/75">
                ({selectedSizeStock > 0 ? `${selectedSizeStock} disp.` : "Agotada"})
              </span>
            )}
          </p>
          <span className="text-xs font-medium text-olive">Confección nacional Bogotá</span>
        </div>
        <div className="mt-2.5 flex flex-wrap gap-2">
          {product.sizes.map((s) => {
            const stockForSize = Math.min(product.stock, getSizeStock(s));
            const sizeDisabled = stockForSize === 0;
            return (
              <button
                key={s}
                type="button"
                disabled={sizeDisabled}
                aria-pressed={size === s}
                aria-label={sizeDisabled ? `Talla ${s} agotada` : `Talla ${s}`}
                onClick={() => {
                  setSize(s);
                  setQty((prev) => Math.max(1, Math.min(prev, stockForSize)));
                  setError("");
                }}
                className={`min-h-11 min-w-12 rounded-lg border px-3.5 py-2 text-sm font-semibold transition ${
                  sizeDisabled
                    ? "cursor-not-allowed border-ink/15 bg-surface-muted/60 text-ink/40 line-through"
                    : size === s
                      ? "border-ink bg-burgundy text-white shadow"
                      : "border-ink/30 bg-white/80 text-ink hover:-translate-y-0.5 hover:border-ink"
                }`}
              >
                {s}
              </button>
            );
          })}
        </div>
        {error && (
          <p role="alert" className="mt-2 text-sm font-semibold text-burgundy-deep">
            {error}
          </p>
        )}

        <details className="mt-3 rounded-lg border border-ink/15 bg-white/65 px-3 py-1 text-xs text-ink">
          <summary className="flex min-h-11 cursor-pointer items-center justify-between font-semibold text-ink hover:text-olive">
            <span>Ver guía de tallas colombianas</span>
            <span aria-hidden="true" className="text-olive">
              ↕
            </span>
          </summary>
          <div className="overflow-x-auto pb-2.5 pt-1">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-ink/15 text-ink/75">
                  <th className="py-1.5 pr-3">Talla</th>
                  <th className="py-1.5 pr-3">{isPijamasGuide ? "Busto" : "Pecho"}</th>
                  <th className="py-1.5 pr-3">{isPijamasGuide ? "Cadera" : "Largo"}</th>
                  <th className="py-1.5">Peso ref.</th>
                </tr>
              </thead>
              <tbody>
                {sizeGuideRows
                  .filter(([t]) => product.sizes.includes(t))
                  .map(([t, col1, col2, col3]) => (
                    <tr key={t} className="border-b border-ink/10 last:border-0">
                      <td className="py-1.5 pr-3 font-semibold">{t}</td>
                      <td className="py-1.5 pr-3">{col1}</td>
                      <td className="py-1.5 pr-3">{col2}</td>
                      <td className="py-1.5">{col3}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </details>
      </div>

      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="glass-pill flex items-center rounded-lg">
            <button
              type="button"
              className="grid h-11 w-11 place-items-center text-lg"
              onClick={() => setQty((q) => Math.max(1, q - 1))}
              aria-label="Reducir cantidad"
            >
              −
            </button>
            <span className="w-8 text-center font-semibold">{qty}</span>
            <button
              type="button"
              className="grid h-11 w-11 place-items-center text-lg"
              onClick={() => setQty((q) => Math.min(maxQty, q + 1))}
              aria-label="Aumentar cantidad"
            >
              +
            </button>
          </div>

          {soldOut ? (
            <button type="button" disabled className="btn-whatsapp min-w-[210px] flex-1">
              <WhatsAppIcon size={19} />
              Agotado
            </button>
          ) : whatsappMissing ? (
            <button type="button" disabled className="btn-whatsapp min-w-[210px] flex-1">
              <WhatsAppIcon size={19} />
              WhatsApp pendiente
            </button>
          ) : !size ? (
            <button
              type="button"
              onClick={() => setError("Selecciona una talla antes de enviar el pedido por WhatsApp")}
              className="btn-whatsapp min-w-[210px] flex-1"
            >
              <WhatsAppIcon size={19} />
              Pedir prenda por WhatsApp
            </button>
          ) : (
            <a
              href={productWhatsAppUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={validateWhatsAppClick}
              className="btn-whatsapp min-w-[210px] flex-1"
            >
              <WhatsAppIcon size={19} />
              Pedir prenda por WhatsApp
            </a>
          )}
        </div>

        <button
          type="button"
          onClick={add}
          disabled={soldOut || (size !== null && selectedSizeStock === 0)}
          className="btn-primary w-full"
        >
          {soldOut
            ? "Sin stock disponible"
            : `Añadir al carrito · ${formatPrice(quote.subtotal)}`}
        </button>

        {quote.wholesaleApplied ? (
          <p className="rounded-lg border border-olive/45 bg-white/90 px-3 py-2 text-xs font-semibold text-ink">
            Descuento mayorista (-15% desde {WHOLESALE_MIN_UNITS} prendas) aplicado: ahorras{" "}
            {formatPrice(quote.wholesaleSavings)}.
          </p>
        ) : (
          <p className="text-xs text-ink/75">
            Desde <strong>{WHOLESALE_MIN_UNITS} prendas</strong> en tu carrito obtienes{" "}
            <strong className="text-olive">-15% mayorista automático</strong>.
          </p>
        )}

        <div className="rounded-lg border border-ink/15 bg-white/60 px-3 py-2 text-xs text-ink">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>
              {missingFreeShipping > 0 ? (
                <>
                  Te faltan <strong>{formatPrice(missingFreeShipping)}</strong> para envío gratis
                </>
              ) : (
                <strong>¡Envío gratis incluido!</strong>
              )}
            </span>
            <span>
              Total estimado:{" "}
              <strong>{formatPrice(quote.total)}</strong>
            </span>
          </div>
          <div
            role="progressbar"
            aria-label="Progreso hacia envío gratis"
            aria-valuemin={0}
            aria-valuemax={FREE_SHIPPING_THRESHOLD}
            aria-valuenow={Math.min(FREE_SHIPPING_THRESHOLD, quote.subtotal)}
            className="mt-1.5 h-2 overflow-hidden rounded border border-ink/25 bg-white"
          >
            <div
              className="h-full bg-ink transition-all"
              style={{ width: `${Math.min(100, (quote.subtotal / FREE_SHIPPING_THRESHOLD) * 100)}%` }}
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink/80">
          <span>Despacho Bogotá y nacional</span>
          {wholesaleWhatsAppUrl ? (
            <a
              href={wholesaleWhatsAppUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center font-semibold text-olive underline underline-offset-4"
            >
              Cotizar curva mayorista →
            </a>
          ) : (
            <span className="inline-flex min-h-11 items-center font-semibold text-olive">
              WhatsApp mayorista pendiente de configurar
            </span>
          )}
        </div>
      </div>

      {added && (
        <div
          role="status"
          aria-live="polite"
          className="glass-surface flex items-center justify-between rounded-lg px-4 py-2 text-sm"
        >
          <span className="font-medium text-ink">✓ Añadido al carrito</span>
          <Link
            href="/carrito"
            className="inline-flex min-h-11 items-center font-semibold text-olive underline underline-offset-4"
          >
            Ver carrito
          </Link>
        </div>
      )}

      {!soldOut && selectedSizeStock > 0 && selectedSizeStock <= 5 && (
        <p className="text-sm font-semibold text-olive">
          {size
            ? `¡Últimas ${selectedSizeStock} unidades en talla ${size}!`
            : `¡Últimas ${product.stock} unidades disponibles en taller!`}
        </p>
      )}
    </div>
  );
}
