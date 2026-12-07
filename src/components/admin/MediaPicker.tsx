"use client";

import Image from "next/image";
import { useState, type ChangeEvent } from "react";
import { isValidLocalMediaPath } from "@/lib/admin-validation";

type MediaPickerProps = {
  selected: string[];
  onChange: (next: string[]) => void;
  availableMedia: string[];
  allowLocalUpload: boolean;
  multiple?: boolean;
  label?: string;
  error?: string;
};

export function MediaPicker({
  selected,
  onChange,
  availableMedia,
  allowLocalUpload,
  multiple = true,
  label = "Fotografías",
  error,
}: MediaPickerProps) {
  const [mediaOptions, setMediaOptions] = useState<string[]>(() => {
    const merged = new Set([...availableMedia, ...selected.filter(Boolean)]);
    return [...merged];
  });
  const [manualPath, setManualPath] = useState("");
  const [localError, setLocalError] = useState("");
  const [uploading, setUploading] = useState(false);
  const [showGallery, setShowGallery] = useState(selected.length === 0);
  const [filterText, setFilterText] = useState("");

  function togglePath(path: string) {
    setLocalError("");
    if (!multiple) {
      onChange(selected[0] === path ? [] : [path]);
      return;
    }
    if (selected.includes(path)) {
      onChange(selected.filter((item) => item !== path));
    } else {
      onChange([...selected, path]);
    }
  }

  function moveImage(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= selected.length) return;
    const copy = [...selected];
    const [moved] = copy.splice(index, 1);
    copy.splice(target, 0, moved);
    onChange(copy);
  }

  function removeImage(path: string) {
    onChange(selected.filter((item) => item !== path));
  }

  function addManualPath() {
    const trimmed = manualPath.trim();
    if (!trimmed) return;
    if (!isValidLocalMediaPath(trimmed)) {
      setLocalError(
        "Usa una ruta local válida que empiece por / (ej. /collections/prenda.webp en formato webp, jpg, png o avif).",
      );
      return;
    }
    setLocalError("");
    if (!mediaOptions.includes(trimmed)) {
      setMediaOptions((prev) => [trimmed, ...prev]);
    }
    if (!multiple) {
      onChange([trimmed]);
    } else if (!selected.includes(trimmed)) {
      onChange([...selected, trimmed]);
    }
    setManualPath("");
  }

  async function handleUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setUploading(true);
    setLocalError("");
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/admin/media", { method: "POST", body: fd });
      const data = (await res.json()) as { ok?: boolean; path?: string; error?: string };
      if (!res.ok || !data.path) {
        setLocalError(data.error ?? "No se pudo subir la imagen.");
        return;
      }
      const newPath = data.path;
      setMediaOptions((prev) => (prev.includes(newPath) ? prev : [newPath, ...prev]));
      onChange(multiple ? [...selected, newPath] : [newPath]);
    } catch {
      setLocalError("Error de red al subir la imagen.");
    } finally {
      setUploading(false);
    }
  }

  const normalizedFilter = filterText.trim().toLowerCase();
  const filteredOptions = normalizedFilter
    ? mediaOptions.filter((m) => m.toLowerCase().includes(normalizedFilter))
    : mediaOptions;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-semibold text-ink">{label}</span>
        <button
          type="button"
          onClick={() => setShowGallery((prev) => !prev)}
          className="inline-flex min-h-11 items-center rounded-md border border-ink/25 bg-white/80 px-3 py-1.5 text-xs font-semibold text-ink hover:border-ink"
        >
          {showGallery ? "Ocultar galería del taller" : `Elegir de galería (${mediaOptions.length})`}
        </button>
      </div>

      {selected.length === 0 ? (
        <p className="rounded-lg border border-dashed border-ink/30 bg-white/60 px-3 py-4 text-xs text-ink/75">
          {multiple
            ? "Aún no hay fotos seleccionadas. Elige una o varias desde la galería del taller."
            : "Sin imagen seleccionada."}
        </p>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
          {selected.map((src, index) => (
            <div
              key={src}
              className="rounded-lg border border-ink/20 bg-white/80 p-2 text-xs"
            >
              <div className="relative aspect-[3/4] overflow-hidden rounded-md bg-surface-muted">
                <Image src={src} alt="" fill sizes="160px" className="object-cover" />
                {multiple && index === 0 && (
                  <span className="absolute left-1.5 top-1.5 rounded bg-burgundy px-1.5 py-0.5 text-[10px] font-bold text-white">
                    Portada
                  </span>
                )}
              </div>
              <p className="mt-1.5 truncate font-mono text-[11px] text-ink/80" title={src}>
                {src.replace(/^\/collections\//, "")}
              </p>
              <div className="mt-1.5 flex items-center justify-between gap-1">
                {multiple && (
                  <div className="flex gap-1">
                    <button
                      type="button"
                      disabled={index === 0}
                      onClick={() => moveImage(index, -1)}
                      aria-label={`Mover imagen ${index + 1} hacia adelante`}
                      className="min-h-11 min-w-11 rounded border border-ink/20 bg-white px-2 text-xs font-semibold disabled:opacity-40"
                    >
                      ←
                    </button>
                    <button
                      type="button"
                      disabled={index === selected.length - 1}
                      onClick={() => moveImage(index, 1)}
                      aria-label={`Mover imagen ${index + 1} hacia atrás`}
                      className="min-h-11 min-w-11 rounded border border-ink/20 bg-white px-2 text-xs font-semibold disabled:opacity-40"
                    >
                      →
                    </button>
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => removeImage(src)}
                  aria-label={`Quitar fotografía ${src.replace(/^\/collections\//, "")}`}
                  className="ml-auto min-h-11 rounded border border-burgundy-deep/35 bg-white px-2.5 text-[11px] font-semibold text-burgundy-deep hover:bg-burgundy-deep hover:text-white"
                >
                  Quitar
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <input
          type="text"
          value={manualPath}
          onChange={(e) => setManualPath(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              addManualPath();
            }
          }}
          placeholder="/collections/nueva-foto.webp"
          aria-label="Ruta local de fotografía"
          className="input !min-h-11 flex-1 !py-1.5 !text-sm"
        />
        <button
          type="button"
          onClick={addManualPath}
          className="btn-outline !px-3.5 !py-1.5 text-xs"
        >
          Añadir ruta
        </button>
        {allowLocalUpload ? (
          <label className="btn-primary cursor-pointer !px-3.5 !py-1.5 text-xs focus-within:outline-3 focus-within:outline-olive focus-within:outline-offset-3">
            {uploading ? "Subiendo…" : "Subir foto (local)"}
            <input
              type="file"
              accept="image/webp,image/png,image/jpeg,image/avif"
              onChange={handleUpload}
              disabled={uploading}
              className="sr-only"
            />
          </label>
        ) : (
          <span className="text-xs text-ink-muted">
            En producción las fotos nuevas se publican vía <code>public/collections/</code>.
          </span>
        )}
      </div>

      {(localError || error) && (
        <p role="alert" className="text-xs font-semibold text-burgundy-deep">
          {localError || error}
        </p>
      )}

      {showGallery && (
        <div className="rounded-xl border border-ink/15 bg-white/70 p-3">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-semibold text-ink/80">
              Fotos disponibles en <code>public/collections</code>
            </p>
            <input
              type="search"
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
              placeholder="Filtrar archivo…"
              aria-label="Filtrar fotos de la galería"
              className="input !min-h-11 !w-48 !py-1 !text-xs"
            />
          </div>
          {filteredOptions.length === 0 ? (
            <p className="py-4 text-center text-xs text-ink-muted">
              No hay archivos que coincidan con “{filterText}”.
            </p>
          ) : (
          <div className="grid max-h-72 grid-cols-3 gap-2 overflow-y-auto pr-1 sm:grid-cols-5 md:grid-cols-6">
            {filteredOptions.map((src) => {
              const active = selected.includes(src);
              return (
                <button
                  key={src}
                  type="button"
                  onClick={() => togglePath(src)}
                  aria-pressed={active}
                  className={`group relative overflow-hidden rounded-lg border-2 p-1 text-left transition ${
                    active
                      ? "border-burgundy bg-burgundy/10 ring-2 ring-burgundy/35"
                      : "border-ink/15 bg-white hover:border-ink"
                  }`}
                >
                  <div className="relative aspect-[3/4] overflow-hidden rounded bg-surface-muted">
                    <Image src={src} alt="" fill sizes="120px" className="object-cover" />
                    {active && (
                      <span className="absolute right-1 top-1 rounded bg-burgundy px-1.5 py-0.5 text-[10px] font-bold text-white">
                        ✓
                      </span>
                    )}
                  </div>
                  <span className="mt-1 block truncate text-[10px] font-medium text-ink">
                    {src.replace(/^\/collections\//, "")}
                  </span>
                </button>
              );
            })}
          </div>
          )}
        </div>
      )}
    </div>
  );
}
