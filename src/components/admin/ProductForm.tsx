"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { deleteProductAction, saveProductAction, type ActionState } from "@/app/admin/actions";
import { MediaPicker } from "@/components/admin/MediaPicker";
import type { ColorOption } from "@/db/schema";
import type { AdminCategoryRow, AdminProductRow } from "@/lib/admin-catalog";
import {
  DEFAULT_SIZES_HOMBRE,
  DEFAULT_SIZES_MUJER,
  PRESET_SIZES,
  PRODUCT_GENDERS,
  WORKSHOP_COLOR_PRESETS,
  computeTotalStockFromVariants,
  reconcileVariantsForSizes,
  slugify,
} from "@/lib/admin-validation";
import { discountPercent, formatPrice } from "@/lib/format";

const INITIAL_STATE: ActionState = { ok: false };

type ProductFormProps = {
  mode: "create" | "edit";
  categories: AdminCategoryRow[];
  availableMedia: string[];
  allowLocalUpload: boolean;
  initialProduct?: AdminProductRow | null;
  isDuplicateTemplate?: boolean;
};

export function ProductForm({
  mode,
  categories,
  availableMedia,
  allowLocalUpload,
  initialProduct,
  isDuplicateTemplate = false,
}: ProductFormProps) {
  const [state, action, pending] = useActionState(saveProductAction, INITIAL_STATE);

  const initialName = initialProduct
    ? isDuplicateTemplate
      ? `${initialProduct.name} (Copia)`
      : initialProduct.name
    : "";
  const initialSlug = initialProduct
    ? isDuplicateTemplate
      ? `${initialProduct.slug}-copia`
      : initialProduct.slug
    : "";

  const [name, setName] = useState(initialName);
  const [slug, setSlug] = useState(initialSlug);
  const [slugTouched, setSlugTouched] = useState(mode === "edit" || isDuplicateTemplate);
  const [categoryId, setCategoryId] = useState<number>(
    initialProduct?.categoryId ?? categories[0]?.id ?? 0,
  );
  const [gender, setGender] = useState<"mujer" | "hombre" | "unisex">(
    (initialProduct?.gender as "mujer" | "hombre" | "unisex") ?? "mujer",
  );
  const [description, setDescription] = useState(initialProduct?.description ?? "");
  const [detailsText, setDetailsText] = useState(
    initialProduct?.details.join("\n") ?? "Confección directa EDNA ATELIER Bogotá",
  );
  const [priceInput, setPriceInput] = useState(
    initialProduct ? String(initialProduct.price) : "84900",
  );
  const [compareAtInput, setCompareAtInput] = useState(
    initialProduct?.compareAtPrice ? String(initialProduct.compareAtPrice) : "",
  );
  const [featured, setFeatured] = useState(initialProduct?.featured ?? false);
  const [isNew, setIsNew] = useState(initialProduct?.isNew ?? mode === "create");
  const [images, setImages] = useState<string[]>(
    initialProduct?.images ?? (availableMedia[0] ? [availableMedia[0]] : []),
  );

  const startingSizes = initialProduct?.sizes.length
    ? initialProduct.sizes
    : [...DEFAULT_SIZES_MUJER];
  const startingVariants = isDuplicateTemplate
    ? startingSizes.map((size) => ({ size, stock: 0 }))
    : reconcileVariantsForSizes(startingSizes, initialProduct?.variants ?? []);

  const [variants, setVariants] = useState<{ size: string; stock: number }[]>(startingVariants);
  const [customSize, setCustomSize] = useState("");
  const [colors, setColors] = useState<ColorOption[]>(
    initialProduct?.colors.length
      ? initialProduct.colors
      : [{ name: "Negro carbón", hex: "#141414" }],
  );
  const [customColorName, setCustomColorName] = useState("");
  const [customColorHex, setCustomColorHex] = useState("#445E53");
  const [confirmDelete, setConfirmDelete] = useState(false);

  const parsedPrice = Number.parseInt(priceInput, 10) || 0;
  const parsedCompareAt = compareAtInput.trim() ? Number.parseInt(compareAtInput, 10) || 0 : null;
  const previewDiscount = discountPercent(parsedPrice, parsedCompareAt);
  const totalStock = computeTotalStockFromVariants(variants);

  function handleNameChange(value: string) {
    setName(value);
    if (!slugTouched) {
      setSlug(slugify(value));
    }
  }

  function toggleSize(size: string) {
    const exists = variants.some((v) => v.size === size);
    if (exists) {
      if (variants.length <= 1) return;
      setVariants(variants.filter((v) => v.size !== size));
    } else {
      setVariants([...variants, { size, stock: 0 }]);
    }
  }

  function applySizePreset(sizesPreset: readonly string[]) {
    setVariants((prev) => reconcileVariantsForSizes(sizesPreset, prev));
  }

  function addCustomSize() {
    const clean = customSize.trim().toUpperCase().slice(0, 10);
    if (!clean) return;
    if (!variants.some((v) => v.size.toUpperCase() === clean)) {
      setVariants((prev) => [...prev, { size: clean, stock: 0 }]);
    }
    setCustomSize("");
  }

  function updateVariantQty(size: string, nextStock: number) {
    const safe = Math.max(0, Math.min(1_000_000, Math.floor(Number.isFinite(nextStock) ? nextStock : 0)));
    setVariants((prev) =>
      prev.map((item) => (item.size === size ? { ...item, stock: safe } : item)),
    );
  }

  function adjustAllStocks(delta: number) {
    setVariants((prev) =>
      prev.map((item) => ({
        ...item,
        stock: Math.max(0, Math.min(1_000_000, item.stock + delta)),
      })),
    );
  }

  function togglePresetColor(preset: ColorOption) {
    const exists = colors.some((c) => c.name.toLowerCase() === preset.name.toLowerCase());
    if (exists) {
      if (colors.length <= 1) return;
      setColors(colors.filter((c) => c.name.toLowerCase() !== preset.name.toLowerCase()));
    } else {
      setColors([...colors, preset]);
    }
  }

  function addCustomColor() {
    const cleanName = customColorName.trim();
    if (!cleanName) return;
    if (colors.some((c) => c.name.toLowerCase() === cleanName.toLowerCase())) return;
    setColors([...colors, { name: cleanName.slice(0, 40), hex: customColorHex.toUpperCase() }]);
    setCustomColorName("");
  }

  function updateColorItem(index: number, patch: Partial<ColorOption>) {
    setColors((prev) => prev.map((c, idx) => (idx === index ? { ...c, ...patch } : c)));
  }

  function removeColorItem(index: number) {
    if (colors.length <= 1) return;
    setColors((prev) => prev.filter((_, idx) => idx !== index));
  }

  const detailsArray = detailsText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  const payloadJson = JSON.stringify({
    name,
    slug: slug || slugify(name),
    description,
    details: detailsArray,
    price: parsedPrice,
    compareAtPrice: parsedCompareAt,
    categoryId,
    gender,
    images,
    sizes: variants.map((v) => v.size),
    colors,
    variants,
    featured,
    isNew,
  });

  return (
    <div className="space-y-6">
      <form action={action} className="space-y-6">
        {mode === "edit" && initialProduct && (
          <input type="hidden" name="id" value={initialProduct.id} />
        )}
        <input type="hidden" name="payload" value={payloadJson} />

        {state.error && (
          <div
            role="alert"
            className="rounded-xl border border-red-800/35 bg-red-50 px-4 py-3 text-sm font-semibold text-red-900"
          >
            {state.error}
          </div>
        )}
        {state.ok && state.message && (
          <div
            role="status"
            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-olive/40 bg-white/90 px-4 py-3 text-sm font-semibold text-olive"
          >
            <span>{state.message}</span>
            {mode === "edit" && (
              <Link href={`/producto/${slug}`} className="underline underline-offset-4 hover:text-ink">
                Ver prenda en tienda →
              </Link>
            )}
          </div>
        )}

        {/* 1. INFORMACIÓN GENERAL */}
        <section className="glass-surface space-y-4 rounded-xl p-5 sm:p-6">
          <h2 className="font-display text-xl font-bold text-ink">Información de la prenda</h2>
          <div className="grid gap-4 md:grid-cols-2">
            <label className="block">
              <span className="mb-1 block text-sm font-medium text-ink">Nombre de la prenda *</span>
              <input
                type="text"
                required
                maxLength={120}
                value={name}
                onChange={(e) => handleNameChange(e.target.value)}
                placeholder="Ej. Pijama Satén Botánica Esmeralda"
                aria-invalid={Boolean(state.fieldErrors?.name)}
                aria-describedby={state.fieldErrors?.name ? "product-error-name" : undefined}
                className="input"
              />
              {state.fieldErrors?.name && (
                <span id="product-error-name" className="mt-1 block text-xs font-semibold text-burgundy-deep">
                  {state.fieldErrors.name}
                </span>
              )}
            </label>

            <label className="block">
              <span className="mb-1 block text-sm font-medium text-ink">
                Slug (ruta en URL <code>/producto/…</code>) *
              </span>
              <input
                type="text"
                required
                maxLength={100}
                value={slug}
                onChange={(e) => {
                  setSlugTouched(true);
                  setSlug(e.target.value.toLowerCase());
                }}
                placeholder="pijama-satin-botanica-esmeralda"
                aria-invalid={Boolean(state.fieldErrors?.slug)}
                aria-describedby={state.fieldErrors?.slug ? "product-error-slug" : undefined}
                className="input font-mono text-sm"
              />
              {state.fieldErrors?.slug && (
                <span id="product-error-slug" className="mt-1 block text-xs font-semibold text-burgundy-deep">
                  {state.fieldErrors.slug}
                </span>
              )}
            </label>

            <label className="block">
              <span className="mb-1 block text-sm font-medium text-ink">Categoría *</span>
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(Number(e.target.value))}
                className="input"
              >
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="mb-1 block text-sm font-medium text-ink">Línea / Género *</span>
              <select
                value={gender}
                onChange={(e) => setGender(e.target.value as "mujer" | "hombre" | "unisex")}
                className="input capitalize"
              >
                {PRODUCT_GENDERS.map((g) => (
                  <option key={g} value={g} className="capitalize">
                    {g}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="block">
            <span className="mb-1 block text-sm font-medium text-ink">Descripción *</span>
            <textarea
              required
              rows={3}
              maxLength={2000}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe tela, corte, caída y ocasión de uso…"
              className="input !min-h-24"
            />
          </label>

          <label className="block">
            <span className="mb-1 block text-sm font-medium text-ink">
              Detalles de confección y cuidados (uno por línea)
            </span>
            <textarea
              rows={4}
              value={detailsText}
              onChange={(e) => setDetailsText(e.target.value)}
              placeholder={"Algodón peinado nacional 190 g/m²\nCosturas planas reforzadas\nDisponible al detal y por mayor"}
              className="input !min-h-24 text-sm"
            />
          </label>
        </section>

        {/* 2. PRECIOS, REMATES Y VISIBILIDAD */}
        <section className="glass-surface space-y-4 rounded-xl p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-xl font-bold text-ink">Precio, remates y etiquetas</h2>
            {previewDiscount > 0 && (
              <span className="rounded-md border border-ink bg-burgundy px-2.5 py-1 text-xs font-bold text-white">
                Etiqueta activa: Remate -{previewDiscount}%
              </span>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1 block text-sm font-medium text-ink">
                Precio de venta (COP) *
              </span>
              <input
                type="number"
                required
                min={100}
                max={50_000_000}
                step={100}
                value={priceInput}
                onChange={(e) => setPriceInput(e.target.value)}
                className="input"
              />
              <span className="mt-1 block text-xs text-ink/70">
                Vista tienda: <strong>{formatPrice(parsedPrice)}</strong>
              </span>
            </label>

            <label className="block">
              <span className="mb-1 block text-sm font-medium text-ink">
                Precio anterior / tachado (opcional para Remate)
              </span>
              <input
                type="number"
                min={100}
                max={50_000_000}
                step={100}
                value={compareAtInput}
                onChange={(e) => setCompareAtInput(e.target.value)}
                placeholder="Vacío = sin descuento"
                aria-invalid={Boolean(state.fieldErrors?.compareAtPrice)}
                aria-describedby={state.fieldErrors?.compareAtPrice ? "product-error-compareAt" : undefined}
                className="input"
              />
              {state.fieldErrors?.compareAtPrice ? (
                <span id="product-error-compareAt" className="mt-1 block text-xs font-semibold text-burgundy-deep">
                  {state.fieldErrors.compareAtPrice}
                </span>
              ) : (
                <span className="mt-1 block text-xs text-ink/70">
                  {parsedCompareAt
                    ? `Precio tachado: ${formatPrice(parsedCompareAt)}`
                    : "Déjalo vacío si la prenda no está en remate."}
                </span>
              )}
            </label>
          </div>

          <div className="flex flex-wrap gap-6 pt-1">
            <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm font-medium text-ink">
              <input
                type="checkbox"
                checked={featured}
                onChange={(e) => setFeatured(e.target.checked)}
                className="h-5 w-5 accent-burgundy"
              />
              <span>Destacado en portada</span>
            </label>

            <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm font-medium text-ink">
              <input
                type="checkbox"
                checked={isNew}
                onChange={(e) => setIsNew(e.target.checked)}
                className="h-5 w-5 accent-burgundy"
              />
              <span>Mostrar insignia “Nuevo”</span>
            </label>
          </div>
        </section>

        {/* 3. TALLAS Y CANTIDADES POR TALLA */}
        <section className="glass-surface space-y-4 rounded-xl p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-xl font-bold text-ink">Tallas e inventario</h2>
              <p className="text-xs text-ink/75">
                Stock total acumulado: <strong className="text-ink">{totalStock} unidades</strong>
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => applySizePreset(DEFAULT_SIZES_MUJER)}
                className="min-h-11 rounded-md border border-ink/25 bg-white/80 px-3 text-xs font-semibold text-ink hover:border-ink"
              >
                Curva XS–XL
              </button>
              <button
                type="button"
                onClick={() => applySizePreset(DEFAULT_SIZES_HOMBRE)}
                className="min-h-11 rounded-md border border-ink/25 bg-white/80 px-3 text-xs font-semibold text-ink hover:border-ink"
              >
                Curva S–XXL
              </button>
              <button
                type="button"
                onClick={() => applySizePreset(["Única"])}
                className="min-h-11 rounded-md border border-ink/25 bg-white/80 px-3 text-xs font-semibold text-ink hover:border-ink"
              >
                Talla única
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {PRESET_SIZES.map((sz) => {
              const active = variants.some((v) => v.size === sz);
              return (
                <button
                  key={sz}
                  type="button"
                  onClick={() => toggleSize(sz)}
                  aria-pressed={active}
                  className={`min-h-11 min-w-12 rounded-md border px-3 py-1.5 text-xs font-bold transition ${
                    active
                      ? "border-ink bg-burgundy text-white"
                      : "border-ink/25 bg-white/75 text-ink hover:border-ink"
                  }`}
                >
                  {sz}
                </button>
              );
            })}
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                maxLength={10}
                value={customSize}
                onChange={(e) => setCustomSize(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addCustomSize();
                  }
                }}
                placeholder="Otra talla…"
                aria-label="Agregar talla personalizada"
                className="input !min-h-11 !w-28 !py-1 !text-xs"
              />
              <button
                type="button"
                onClick={addCustomSize}
                className="min-h-11 rounded-md border border-ink/25 bg-white/80 px-3 text-xs font-semibold hover:border-ink"
              >
                + Talla
              </button>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3 md:grid-cols-5">
            {variants.map((v) => (
              <div
                key={v.size}
                className="rounded-lg border border-ink/15 bg-white/80 p-3"
              >
                <div className="flex items-center justify-between gap-1">
                  <label htmlFor={`qty-${v.size}`} className="text-sm font-bold text-ink">
                    Talla {v.size}
                  </label>
                  {variants.length > 1 && (
                    <button
                      type="button"
                      onClick={() => toggleSize(v.size)}
                      aria-label={`Quitar talla ${v.size}`}
                      className="grid min-h-11 min-w-11 place-items-center rounded text-sm font-bold text-ink-muted hover:text-burgundy-deep"
                    >
                      ×
                    </button>
                  )}
                </div>
                <input
                  id={`qty-${v.size}`}
                  type="number"
                  min={0}
                  max={1_000_000}
                  value={v.stock}
                  onChange={(e) => updateVariantQty(v.size, Number.parseInt(e.target.value || "0", 10))}
                  className="input mt-2 !min-h-11 !py-1.5 text-sm font-semibold"
                />
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-ink/75">Ajuste rápido en todas las tallas:</span>
            <button
              type="button"
              onClick={() => adjustAllStocks(5)}
              className="min-h-11 rounded border border-ink/25 bg-white px-3 font-semibold hover:border-ink"
            >
              +5 uds c/u
            </button>
            <button
              type="button"
              onClick={() => adjustAllStocks(10)}
              className="min-h-11 rounded border border-ink/25 bg-white px-3 font-semibold hover:border-ink"
            >
              +10 uds c/u
            </button>
            <button
              type="button"
              onClick={() => adjustAllStocks(-1)}
              className="min-h-11 rounded border border-ink/25 bg-white px-3 font-semibold hover:border-ink"
            >
              -1 ud c/u
            </button>
          </div>
        </section>

        {/* 4. COLORES */}
        <section className="glass-surface space-y-4 rounded-xl p-5 sm:p-6">
          <h2 className="font-display text-xl font-bold text-ink">Colores disponibles</h2>

          <div className="flex flex-wrap gap-2">
            {WORKSHOP_COLOR_PRESETS.map((preset) => {
              const active = colors.some(
                (c) => c.name.toLowerCase() === preset.name.toLowerCase(),
              );
              return (
                <button
                  key={preset.name}
                  type="button"
                  onClick={() => togglePresetColor(preset)}
                  aria-pressed={active}
                  className={`inline-flex min-h-11 items-center gap-2 rounded-md border px-3 py-1.5 text-xs font-semibold transition ${
                    active
                      ? "border-ink bg-burgundy text-white"
                      : "border-ink/20 bg-white/80 text-ink hover:border-ink"
                  }`}
                >
                  <span
                    className="h-3.5 w-3.5 rounded-full border border-ink/40"
                    style={{ backgroundColor: preset.hex }}
                    aria-hidden="true"
                  />
                  {preset.name}
                </button>
              );
            })}
          </div>

          <div className="space-y-2">
            {colors.map((color, index) => (
              <div
                key={index}
                className="flex flex-wrap items-center gap-2 rounded-lg border border-ink/15 bg-white/75 p-2"
              >
                <input
                  type="color"
                  value={/^#[0-9a-fA-F]{6}$/.test(color.hex) ? color.hex : "#141414"}
                  onChange={(e) => updateColorItem(index, { hex: e.target.value.toUpperCase() })}
                  aria-label={`Tono visual de ${color.name}`}
                  className="h-11 w-12 cursor-pointer rounded border border-ink/25 bg-white p-1"
                />
                <input
                  type="text"
                  maxLength={40}
                  value={color.name}
                  onChange={(e) => updateColorItem(index, { name: e.target.value })}
                  aria-label={`Nombre del color ${index + 1}`}
                  className="input !min-h-11 flex-1 !py-1.5 !text-sm"
                />
                <input
                  type="text"
                  maxLength={7}
                  value={color.hex}
                  onChange={(e) => updateColorItem(index, { hex: e.target.value.toUpperCase() })}
                  aria-label={`Código hex del color ${index + 1}`}
                  className="input !min-h-11 !w-28 font-mono !text-xs"
                />
                {colors.length > 1 && (
                  <button
                    type="button"
                    onClick={() => removeColorItem(index)}
                    className="min-h-11 rounded border border-red-800/30 bg-red-50 px-3 text-xs font-semibold text-red-900 hover:bg-red-100"
                  >
                    Quitar
                  </button>
                )}
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2 border-t border-ink/10 pt-3">
            <input
              type="color"
              value={customColorHex}
              onChange={(e) => setCustomColorHex(e.target.value.toUpperCase())}
              aria-label="Color personalizado hex"
              className="h-11 w-12 cursor-pointer rounded border border-ink/25 bg-white p-1"
            />
            <input
              type="text"
              maxLength={40}
              value={customColorName}
              onChange={(e) => setCustomColorName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addCustomColor();
                }
              }}
              placeholder="Nuevo color personalizado (ej. Palo de rosa)"
              aria-label="Nombre de nuevo color"
              className="input !min-h-11 flex-1 !py-1.5 !text-sm"
            />
            <button
              type="button"
              onClick={addCustomColor}
              className="btn-outline !px-3.5 !py-1.5 text-xs"
            >
              + Añadir color
            </button>
          </div>
        </section>

        {/* 5. FOTOGRAFÍAS */}
        <section className="glass-surface rounded-xl p-5 sm:p-6">
          <MediaPicker
            selected={images}
            onChange={setImages}
            availableMedia={availableMedia}
            allowLocalUpload={allowLocalUpload}
            multiple
            label="Fotografías de la prenda (la primera será la portada)"
            error={state.fieldErrors?.images}
          />
        </section>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link href="/admin/productos" className="btn-outline">
            ← Volver al catálogo
          </Link>
          <button type="submit" disabled={pending} className="btn-primary min-w-48">
            {pending
              ? "Guardando…"
              : mode === "create"
                ? "Crear prenda"
                : "Guardar cambios"}
          </button>
        </div>
      </form>

      {mode === "edit" && initialProduct && (
        <section className="glass-card rounded-xl border border-red-900/25 p-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-lg font-bold text-ink">Eliminar prenda</h2>
              <p className="text-xs text-ink/75">
                Las órdenes históricas conservan su detalle, pero no se permite borrar prendas con pedidos abiertos o pagados en curso.
              </p>
            </div>
            {!confirmDelete ? (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="min-h-11 rounded-md border border-red-800/40 bg-red-50 px-4 py-2 text-sm font-semibold text-red-900 hover:bg-red-100"
              >
                Eliminar prenda…
              </button>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                <form action={deleteProductAction}>
                  <input type="hidden" name="id" value={initialProduct.id} />
                  <button
                    type="submit"
                    className="min-h-11 rounded-md border border-red-900 bg-red-800 px-4 py-2 text-sm font-semibold text-white hover:bg-red-900"
                  >
                    Confirmar eliminación definitiva
                  </button>
                </form>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="btn-outline !px-4 !py-2 text-sm"
                >
                  Cancelar
                </button>
              </div>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
