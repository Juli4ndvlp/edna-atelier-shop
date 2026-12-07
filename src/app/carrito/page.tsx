"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { cartActions, useCart } from "@/lib/cart";
import {
  FREE_SHIPPING_THRESHOLD,
  WHOLESALE_MIN_UNITS,
  formatPrice,
  quoteOrderLines,
} from "@/lib/format";
import { buildSafeWhatsAppUrl, formatCartWhatsAppMessage } from "@/lib/whatsapp";

type CartQuoteResponse = {
  totalUnits: number;
  wholesaleApplied: boolean;
  regularSubtotal: number;
  subtotal: number;
  wholesaleSavings: number;
  shipping: number;
  total: number;
  items: {
    productId: number;
    size: string;
    price: number;
    regularPrice: number;
    availableStock: number;
    available: boolean;
    issue?: string;
  }[];
};

export default function CartPage() {
  const { items, count } = useCart();
  const [serverQuote, setServerQuote] = useState<
    (CartQuoteResponse & { signature: string }) | null
  >(null);

  const signature = JSON.stringify(
    items.map(({ productId, size, color, quantity }) => ({ productId, size, color, quantity })),
  );

  useEffect(() => {
    if (items.length === 0) return;
    const controller = new AbortController();
    fetch("/api/cart/quote", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: controller.signal,
      body: JSON.stringify({
        items: items.map(({ productId, size, color, quantity }) => ({
          productId,
          size,
          color,
          quantity,
        })),
      }),
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: CartQuoteResponse | null) => {
        if (data && Array.isArray(data.items)) {
          setServerQuote({ ...data, signature });
        }
      })
      .catch(() => {
        // Mantiene cálculo local de respaldo si la consulta de cotización falla.
      });
    return () => controller.abort();
  }, [items, signature]);

  if (items.length === 0) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center">
        <div className="glass-surface rounded-xl p-10">
          <p className="text-5xl" aria-hidden="true">
            🧺
          </p>
          <h1 className="font-display mt-4 text-3xl font-bold text-ink sm:text-4xl">
            Tu carrito está vacío
          </h1>
          <p className="mt-2 text-ink/75">Explora las pijamas, buzos y ofertas imperdibles de EDNA ATELIER.</p>
          <Link href="/tienda" className="btn-primary mt-8">
            Ir al catálogo
          </Link>
        </div>
      </div>
    );
  }

  const fallbackQuote = quoteOrderLines(
    items.map((i) => ({ productId: i.productId, unitPrice: i.price, quantity: i.quantity })),
  );
  const activeQuote = serverQuote?.signature === signature ? serverQuote : null;
  const subtotal = activeQuote?.subtotal ?? fallbackQuote.subtotal;
  const wholesaleApplied = activeQuote?.wholesaleApplied ?? fallbackQuote.wholesaleApplied;
  const wholesaleSavings = activeQuote?.wholesaleSavings ?? fallbackQuote.wholesaleSavings;
  const shipping = activeQuote?.shipping ?? fallbackQuote.shipping;
  const total = activeQuote?.total ?? fallbackQuote.total;
  const missing = Math.max(0, FREE_SHIPPING_THRESHOLD - subtotal);
  const missingWholesaleUnits = Math.max(0, WHOLESALE_MIN_UNITS - count);
  const stockIssues = activeQuote?.items.filter((entry) => entry.issue) ?? [];

  const whatsappUrl = buildSafeWhatsAppUrl(
    formatCartWhatsAppMessage({
      items: items.map((i, idx) => ({
        name: i.name,
        size: i.size,
        color: i.color,
        quantity: i.quantity,
        price: activeQuote?.items[idx]?.price ?? fallbackQuote.lines[idx]?.unitPrice ?? i.price,
        slug: i.slug,
      })),
      totals: { subtotal, shipping, total },
    }),
  );

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <h1 className="font-display text-3xl font-bold text-ink sm:text-4xl">Tu carrito</h1>

      <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_390px] lg:gap-10">
        <div>
          <div className="glass-surface mb-4 rounded-xl p-4 text-sm text-ink">
            {missing > 0 ? (
              <>
                Te faltan <strong>{formatPrice(missing)}</strong> para envío gratis en Bogotá y
                Colombia.
              </>
            ) : (
              <>🎉 ¡Tu pedido califica para envío gratis!</>
            )}
            <div
              role="progressbar"
              aria-label="Progreso hacia envío gratis"
              aria-valuemin={0}
              aria-valuemax={FREE_SHIPPING_THRESHOLD}
              aria-valuenow={Math.min(FREE_SHIPPING_THRESHOLD, subtotal)}
              className="mt-2 h-2.5 overflow-hidden rounded-md border border-ink/30 bg-white/90"
            >
              <div
                className="h-full bg-ink transition-all"
                style={{ width: `${Math.min(100, (subtotal / FREE_SHIPPING_THRESHOLD) * 100)}%` }}
              />
            </div>
          </div>

          <div
            className={`mb-6 rounded-xl border p-4 text-sm ${
              wholesaleApplied
                ? "border-olive/45 bg-white/90 font-medium text-ink"
                : "border-ink/15 bg-white/75 text-ink/85"
            }`}
          >
            {wholesaleApplied ? (
              <>
                🏷️ <strong>Tarifa mayorista activa (-15%):</strong> estás ahorrando{" "}
                <strong>{formatPrice(wholesaleSavings)}</strong> por llevar {count} prendas.
              </>
            ) : (
              <>
                Agrega <strong>{missingWholesaleUnits}</strong>{" "}
                {missingWholesaleUnits === 1 ? "prenda más" : "prendas más"} para activar{" "}
                <strong className="text-olive">-15% mayorista automático</strong> (desde{" "}
                {WHOLESALE_MIN_UNITS} unidades).
              </>
            )}
          </div>

          {stockIssues.length > 0 && (
            <div
              role="alert"
              className="mb-6 rounded-xl border border-burgundy-deep/40 bg-white/95 p-4 text-sm text-burgundy-deep"
            >
              <p className="font-semibold">Revisa la disponibilidad de talla:</p>
              <ul className="mt-1 list-disc pl-5">
                {stockIssues.map((issue, idx) => (
                  <li key={`${issue.productId}-${issue.size}-${idx}`}>{issue.issue}</li>
                ))}
              </ul>
            </div>
          )}

          <ul className="space-y-4">
            {items.map((item, idx) => {
              const quotedItem = activeQuote?.items[idx];
              const lineUnitPrice =
                quotedItem?.price ?? fallbackQuote.lines[idx]?.unitPrice ?? item.price;
              const maxAllowed = quotedItem ? Math.max(1, Math.min(20, quotedItem.availableStock)) : 20;

              return (
                <li
                  key={`${item.productId}-${item.size}-${item.color}`}
                  className="glass-card glass-interactive flex gap-3 rounded-xl p-3.5 sm:gap-4 sm:p-4"
                >
                  <Link
                    href={`/producto/${item.slug}`}
                    tabIndex={-1}
                    aria-hidden="true"
                    className="relative h-28 w-20 shrink-0 overflow-hidden rounded-lg bg-surface-muted sm:h-32 sm:w-24"
                  >
                    {item.image && (
                      <Image
                        src={item.image}
                        alt=""
                        fill
                        sizes="96px"
                        className="object-cover"
                      />
                    )}
                  </Link>
                  <div className="flex min-w-0 flex-1 flex-col">
                    <div className="flex justify-between gap-2">
                      <div className="min-w-0">
                        <Link
                          href={`/producto/${item.slug}`}
                          className="font-semibold text-ink hover:text-olive"
                        >
                          {item.name}
                        </Link>
                        <p className="text-sm text-ink/75">
                          Talla {item.size} · {item.color}
                        </p>
                        {quotedItem?.issue && (
                          <p className="mt-0.5 text-xs font-semibold text-burgundy-deep">
                            {quotedItem.issue}
                          </p>
                        )}
                      </div>
                      <p className="shrink-0 whitespace-nowrap font-semibold text-ink">
                        {formatPrice(lineUnitPrice * item.quantity)}
                      </p>
                    </div>
                    <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-3">
                      <div className="glass-pill flex items-center rounded-lg">
                        <button
                          type="button"
                          className="grid h-11 w-11 place-items-center text-lg"
                          aria-label={`Reducir cantidad de ${item.name}`}
                          onClick={() => cartActions.setQuantity(item, item.quantity - 1)}
                        >
                          −
                        </button>
                        <span className="w-7 text-center text-sm font-semibold">{item.quantity}</span>
                        <button
                          type="button"
                          className="grid h-11 w-11 place-items-center text-lg"
                          aria-label={`Aumentar cantidad de ${item.name}`}
                          disabled={item.quantity >= maxAllowed}
                          onClick={() =>
                            cartActions.setQuantity(item, Math.min(maxAllowed, item.quantity + 1))
                          }
                        >
                          +
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => cartActions.remove(item)}
                        className="min-h-11 px-3 text-sm font-medium text-ink/75 underline underline-offset-4 hover:text-olive"
                      >
                        Eliminar
                      </button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>

        <aside className="glass-surface h-fit rounded-xl p-6">
          <h2 className="text-lg font-semibold text-ink">Resumen del pedido</h2>
          <dl className="mt-4 space-y-3 text-sm text-ink">
            {wholesaleSavings > 0 && (
              <div className="flex justify-between text-olive">
                <dt>Descuento mayorista (-15%)</dt>
                <dd className="font-semibold">−{formatPrice(wholesaleSavings)}</dd>
              </div>
            )}
            <div className="flex justify-between">
              <dt className="text-ink/80">Subtotal</dt>
              <dd className="font-medium">{formatPrice(subtotal)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-ink/80">Envío estimado</dt>
              <dd className="font-medium">{shipping === 0 ? "Gratis" : formatPrice(shipping)}</dd>
            </div>
            <div className="flex justify-between border-t border-ink/10 pt-3 text-base font-semibold">
              <dt>Total</dt>
              <dd>{formatPrice(total)}</dd>
            </div>
          </dl>

          {whatsappUrl ? (
            <a href={whatsappUrl} target="_blank" rel="noopener noreferrer" className="btn-whatsapp mt-6 w-full">
              Pedir todo por WhatsApp
            </a>
          ) : (
            <button type="button" disabled className="btn-whatsapp mt-6 w-full">
              WhatsApp pendiente de configurar
            </button>
          )}

          <Link href="/checkout" className="btn-primary mt-3 w-full">
            Completar datos de entrega
          </Link>

          <Link
            href="/tienda"
            className="mt-3 inline-flex min-h-11 w-full items-center justify-center text-sm font-medium text-ink underline underline-offset-4 hover:text-olive"
          >
            Seguir comprando
          </Link>
        </aside>
      </div>
    </div>
  );
}
