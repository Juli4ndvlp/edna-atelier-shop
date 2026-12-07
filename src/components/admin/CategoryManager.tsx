"use client";

import { useActionState, useState } from "react";
import {
  deleteCategoryAction,
  saveCategoryAction,
  type ActionState,
} from "@/app/admin/actions";
import { MediaPicker } from "@/components/admin/MediaPicker";
import type { AdminCategoryRow } from "@/lib/admin-catalog";
import { slugify } from "@/lib/admin-validation";

const INITIAL_STATE: ActionState = { ok: false };

function CategoryCardEditor({
  category,
  availableMedia,
  allowLocalUpload,
}: {
  category: AdminCategoryRow;
  availableMedia: string[];
  allowLocalUpload: boolean;
}) {
  const [state, action, pending] = useActionState(saveCategoryAction, INITIAL_STATE);
  const [name, setName] = useState(category.name);
  const [slug, setSlug] = useState(category.slug);
  const [description, setDescription] = useState(category.description);
  const [image, setImage] = useState(category.image ? [category.image] : []);
  const [confirmDelete, setConfirmDelete] = useState(false);

  return (
    <article className="glass-card rounded-xl p-5">
      <form action={action} className="space-y-4">
        <input type="hidden" name="id" value={category.id} />
        <input type="hidden" name="image" value={image[0] ?? ""} />

        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ink/10 pb-3">
          <div>
            <h2 className="font-display text-xl font-bold text-ink">{category.name}</h2>
            <p className="text-xs text-ink/70">
              {category.productCount} {category.productCount === 1 ? "prenda" : "prendas"} asignadas ·{" "}
              <code>/tienda?categoria={category.slug}</code>
            </p>
          </div>
          {state.ok && state.message && (
            <span role="status" className="text-xs font-semibold text-olive">
              ✓ {state.message}
            </span>
          )}
          {state.error && (
            <span role="alert" className="text-xs font-semibold text-burgundy-deep">
              {state.error}
            </span>
          )}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1 block text-xs font-semibold text-ink">Nombre *</span>
            <input
              name="name"
              type="text"
              required
              maxLength={80}
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="input !text-sm"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-semibold text-ink">Slug *</span>
            <input
              name="slug"
              type="text"
              required
              maxLength={60}
              value={slug}
              onChange={(e) => setSlug(e.target.value.toLowerCase())}
              className="input font-mono !text-sm"
            />
          </label>
        </div>

        <label className="block">
          <span className="mb-1 block text-xs font-semibold text-ink">Descripción</span>
          <textarea
            name="description"
            rows={2}
            maxLength={400}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="input !min-h-16 !text-sm"
          />
        </label>

        <MediaPicker
          selected={image}
          onChange={setImage}
          availableMedia={availableMedia}
          allowLocalUpload={allowLocalUpload}
          multiple={false}
          label="Imagen de portada de la categoría"
        />

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <button type="submit" disabled={pending} className="btn-primary !px-4 !py-2 text-sm">
            {pending ? "Guardando…" : "Guardar categoría"}
          </button>

          {category.productCount > 0 ? (
            <span className="text-xs text-ink-muted">
              No se puede eliminar mientras tenga prendas asignadas.
            </span>
          ) : !confirmDelete ? (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="min-h-11 rounded-md border border-red-800/35 bg-red-50 px-3.5 py-1.5 text-xs font-semibold text-red-900 hover:bg-red-100"
            >
              Eliminar categoría
            </button>
          ) : null}
        </div>
      </form>

      {category.productCount === 0 && confirmDelete && (
        <div className="mt-3 flex flex-wrap items-center justify-end gap-2 border-t border-ink/10 pt-3">
          <form action={deleteCategoryAction}>
            <input type="hidden" name="id" value={category.id} />
            <button
              type="submit"
              className="min-h-11 rounded-md border border-red-900 bg-red-800 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-red-900"
            >
              Confirmar eliminación
            </button>
          </form>
          <button
            type="button"
            onClick={() => setConfirmDelete(false)}
            className="btn-outline !px-3.5 !py-1.5 text-xs"
          >
            Cancelar
          </button>
        </div>
      )}
    </article>
  );
}

export function CategoryManager({
  categories,
  availableMedia,
  allowLocalUpload,
}: {
  categories: AdminCategoryRow[];
  availableMedia: string[];
  allowLocalUpload: boolean;
}) {
  const [createState, createAction, createPending] = useActionState(
    saveCategoryAction,
    INITIAL_STATE,
  );
  const [newName, setNewName] = useState("");
  const [newSlug, setNewSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);
  const [newDesc, setNewDesc] = useState("");
  const [newImage, setNewImage] = useState<string[]>(
    availableMedia[0] ? [availableMedia[0]] : [],
  );

  return (
    <div className="space-y-8">
      <section className="glass-surface rounded-xl p-5 sm:p-6">
        <h2 className="font-display text-xl font-bold text-ink">Nueva categoría</h2>
        <p className="mt-1 text-xs text-ink/75">
          Crea líneas nuevas del catálogo (ej. Batas, Conjuntos térmicos, Accesorios).
        </p>

        <form action={createAction} className="mt-4 space-y-4">
          <input type="hidden" name="image" value={newImage[0] ?? ""} />

          {createState.error && (
            <p role="alert" className="rounded-lg border border-red-800/30 bg-red-50 px-3 py-2 text-xs font-semibold text-red-900">
              {createState.error}
            </p>
          )}
          {createState.ok && createState.message && (
            <p role="status" className="rounded-lg border border-olive/35 bg-white/90 px-3 py-2 text-xs font-semibold text-olive">
              ✓ {createState.message}
            </p>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-ink">Nombre *</span>
              <input
                name="name"
                type="text"
                required
                maxLength={80}
                value={newName}
                onChange={(e) => {
                  const val = e.target.value;
                  setNewName(val);
                  if (!slugTouched) setNewSlug(slugify(val));
                }}
                placeholder="Ej. Batas y descanso"
                className="input !text-sm"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-ink">Slug *</span>
              <input
                name="slug"
                type="text"
                required
                maxLength={60}
                value={newSlug}
                onChange={(e) => {
                  setSlugTouched(true);
                  setNewSlug(e.target.value.toLowerCase());
                }}
                placeholder="batas-descanso"
                className="input font-mono !text-sm"
              />
            </label>
          </div>

          <label className="block">
            <span className="mb-1 block text-xs font-semibold text-ink">Descripción</span>
            <textarea
              name="description"
              rows={2}
              maxLength={400}
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
              placeholder="Descripción breve para la portada y cabecera de tienda…"
              className="input !min-h-16 !text-sm"
            />
          </label>

          <MediaPicker
            selected={newImage}
            onChange={setNewImage}
            availableMedia={availableMedia}
            allowLocalUpload={allowLocalUpload}
            multiple={false}
            label="Foto de portada"
          />

          <button type="submit" disabled={createPending} className="btn-primary">
            {createPending ? "Creando…" : "Crear categoría"}
          </button>
        </form>
      </section>

      <section className="space-y-4">
        <h2 className="font-display text-xl font-bold text-ink">
          Categorías existentes ({categories.length})
        </h2>
        <div className="space-y-4">
          {categories.map((cat) => (
            <CategoryCardEditor
              key={cat.id}
              category={cat}
              availableMedia={availableMedia}
              allowLocalUpload={allowLocalUpload}
            />
          ))}
        </div>
      </section>
    </div>
  );
}
