"use client";

import Image from "next/image";
import Link from "next/link";
import { useActionState, useState } from "react";
import {
  quickUpdateProductAction,
  updateProductInventoryAction,
  type ActionState,
} from "@/app/admin/actions";
import type { AdminProductRow } from "@/lib/admin-catalog";
import { computeTotalStockFromVariants } from "@/lib/admin-validation";
import { discountPercent, formatPrice } from "@/lib/format";

const INITIAL_STATE: ActionState = { ok: false };

export function ProductCatalogRow({ product }: { product: AdminProductRow }) {
  const [invState, invAction, invPending] = useActionState(
    updateProductInventoryAction,
    INITIAL_STATE,
  );
  const [quickState, quickAction, quickPending] = useActionState(
    quickUpdateProductAction,
    INITIAL_STATE,
  );

  const [variants, setVariants] = useState<{ size: string; stock: number }[]>(product.variants);
  const [fallbackStock, setFallbackStock] = useState(product.stock);
  const [price, setPrice] = useState(String(product.price));
  const [compareAt, setCompareAt] = useState(
    product.compareAtPrice ? String(product.compareAtPrice) : "",
  );
  const [featured, setFeatured] = useState(product.featured);
  const [isNew, setIsNew] = useState(product.isNew);

  const totalStock =
    variants.length > 0 ? computeTotalStockFromVariants(variants) : fallbackStock;
  const parsedPrice = Number.parseInt(price, 10) || 0;
  const parsedCompareAt = compareAt.trim() ? Number.parseInt(compareAt, 10) || 0 : null;
  const pct = discountPercent(parsedPrice, parsedCompareAt);

  function setSizeStock(size: string, val: number) {
    const safe = Math.max(0, Math.min(1_000_000, Math.floor(Number.isFinite(val) ? val : 0)));
    setVariants((prev) => prev.map((v) => (v.size === size ? { ...v, stock: safe } : v)));
  }

  return (
    <article className="glass-card rounded-xl p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-ink/10 pb-4">
        <div className="flex items-start gap-3.5">
          <div className="relative h-20 w-16 shrink-0 overflow-hidden rounded-lg border border-ink/15 bg-surface-muted">
            {product.images[0] && (
              <Image
                src={product.images[0]}
                alt={product.name}
                fill
                sizes="64px"
                className="object-cover"
              />
            )}
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-olive">
                {product.categoryName} · {product.gender}
              </span>
              {totalStock === 0 ? (
                <span className="rounded border border-red-800/35 bg-red-100 px-2 py-0.5 text-[11px] font-bold text-red-900">
                  Agotado
                </span>
              ) : totalStock <= 5 ? (
                <span className="rounded border border-ink bg-burgundy px-2 py-0.5 text-[11px] font-bold text-white">
                  Stock bajo ({totalStock})
                </span>
              ) : (
                <span className="rounded border border-olive/35 bg-white/80 px-2 py-0.5 text-[11px] font-semibold text-olive">
                  {totalStock} uds en taller
                </span>
              )}
              {pct > 0 && (
                <span className="rounded border border-ink/30 bg-ink px-2 py-0.5 text-[11px] font-semibold text-white">
                  Remate -{pct}%
                </span>
              )}
            </div>
            <h2 className="font-display mt-1 text-lg font-bold text-ink">
              <Link href={`/admin/productos/${product.id}`} className="hover:text-olive">
                {product.name}
              </Link>
            </h2>
            <p className="font-mono text-xs text-ink-muted">/{product.slug}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={`/admin/productos/${product.id}`}
            className="btn-primary !px-3.5 !py-1.5 text-xs"
          >
            Editar prenda
          </Link>
          <Link
            href={`/admin/productos/nuevo?duplicar=${product.id}`}
            className="btn-outline !px-3 !py-1.5 text-xs"
          >
            Duplicar
          </Link>
          <Link
            href={`/producto/${product.slug}`}
            className="inline-flex min-h-11 items-center px-2 text-xs font-semibold text-olive underline underline-offset-4 hover:text-ink"
          >
            Ver en tienda →
          </Link>
        </div>
      </div>

      <div className="mt-4 grid gap-5 lg:grid-cols-[1.35fr_1fr]">
        {/* CANTIDADES POR TALLA */}
        <form action={invAction} className="space-y-3">
          <input type="hidden" name="productId" value={product.id} />
          <input type="hidden" name="variants" value={JSON.stringify(variants)} />

          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-ink/75">
              Cantidades por talla (Total: {totalStock})
            </span>
            {invState.message && (
              <span role="status" className="text-xs font-semibold text-olive">
                ✓ {invState.message}
              </span>
            )}
            {invState.error && (
              <span role="alert" className="text-xs font-semibold text-burgundy-deep">
                {invState.error}
              </span>
            )}
          </div>

          {variants.length > 0 ? (
            <div className="flex flex-wrap items-end gap-2">
              {variants.map((v) => (
                <label
                  key={v.size}
                  className="flex flex-col rounded-lg border border-ink/15 bg-white/80 px-2.5 py-1.5"
                >
                  <span className="text-[11px] font-bold text-ink">{v.size}</span>
                  <input
                    type="number"
                    min={0}
                    max={1_000_000}
                    value={v.stock}
                    onChange={(e) =>
                      setSizeStock(v.size, Number.parseInt(e.target.value || "0", 10))
                    }
                    aria-label={`Stock de ${product.name} talla ${v.size}`}
                    className={`input mt-1 !min-h-11 !w-16 !px-2 !py-1 !text-xs font-semibold ${
                      v.stock <= 2 ? "!border-burgundy !bg-burgundy/10" : ""
                    }`}
                  />
                </label>
              ))}
              <button
                type="submit"
                disabled={invPending}
                className="min-h-11 rounded-md border border-ink/35 bg-white px-4 py-2 text-xs font-bold text-ink transition hover:bg-ink hover:text-white disabled:opacity-50"
              >
                {invPending ? "Guardando…" : "Guardar stock"}
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <input
                name="fallbackStock"
                type="number"
                min={0}
                max={1_000_000}
                value={fallbackStock}
                onChange={(e) =>
                  setFallbackStock(Math.max(0, Number.parseInt(e.target.value || "0", 10) || 0))
                }
                aria-label={`Stock total de ${product.name}`}
                className="input !min-h-11 !w-24 !py-1.5 text-sm"
              />
              <button
                type="submit"
                disabled={invPending}
                className="min-h-11 rounded-md border border-ink/35 bg-white px-4 py-2 text-xs font-bold text-ink transition hover:bg-ink hover:text-white disabled:opacity-50"
              >
                {invPending ? "Guardando…" : "Guardar stock"}
              </button>
            </div>
          )}
        </form>

        {/* PRECIO, REMATE Y ETIQUETAS */}
        <form action={quickAction} className="space-y-3 border-t border-ink/10 pt-4 lg:border-l lg:border-t-0 lg:pl-5 lg:pt-0">
          <input type="hidden" name="productId" value={product.id} />

          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-ink/75">
              Precio y visibilidad ({formatPrice(parsedPrice)})
            </span>
            {quickState.message && (
              <span role="status" className="text-xs font-semibold text-olive">
                ✓ {quickState.message}
              </span>
            )}
            {quickState.error && (
              <span role="alert" className="text-xs font-semibold text-burgundy-deep">
                {quickState.error}
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2">
            <label className="block">
              <span className="text-[11px] font-medium text-ink/75">Precio COP</span>
              <input
                name="price"
                type="number"
                required
                min={100}
                max={50_000_000}
                step={100}
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                aria-label={`Precio de ${product.name}`}
                className="input mt-0.5 !min-h-11 !py-1.5 !text-xs font-semibold"
              />
            </label>
            <label className="block">
              <span className="text-[11px] font-medium text-ink/75">Antes (remate)</span>
              <input
                name="compareAtPrice"
                type="number"
                min={100}
                max={50_000_000}
                step={100}
                value={compareAt}
                onChange={(e) => setCompareAt(e.target.value)}
                placeholder="Sin remate"
                aria-label={`Precio anterior de ${product.name}`}
                className="input mt-0.5 !min-h-11 !py-1.5 !text-xs"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-4 text-xs font-medium text-ink">
              <label className="flex min-h-11 cursor-pointer items-center gap-1.5">
                <input
                  type="checkbox"
                  name="featured"
                  checked={featured}
                  onChange={(e) => setFeatured(e.target.checked)}
                  className="h-4 w-4 accent-burgundy"
                />
                <span>Destacado</span>
              </label>
              <label className="flex min-h-11 cursor-pointer items-center gap-1.5">
                <input
                  type="checkbox"
                  name="isNew"
                  checked={isNew}
                  onChange={(e) => setIsNew(e.target.checked)}
                  className="h-4 w-4 accent-burgundy"
                />
                <span>Nuevo</span>
              </label>
            </div>
            <button
              type="submit"
              disabled={quickPending}
              className="min-h-11 rounded-md border border-ink/35 bg-white px-3.5 py-1.5 text-xs font-bold text-ink transition hover:bg-ink hover:text-white disabled:opacity-50"
            >
              {quickPending ? "Guardando…" : "Actualizar precio"}
            </button>
          </div>
        </form>
      </div>
    </article>
  );
}
