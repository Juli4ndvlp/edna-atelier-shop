import type { Metadata } from "next";
import { CategoryManager } from "@/components/admin/CategoryManager";
import { db } from "@/db";
import { getAdminCategories } from "@/lib/admin-catalog";
import { requireAdmin } from "@/lib/admin-auth";
import { listWorkshopMediaPaths } from "@/lib/admin-media";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Categorías",
  robots: { index: false, follow: false },
};

const ERROR_MESSAGES: Record<string, string> = {
  category_has_products:
    "No puedes eliminar una categoría que todavía tiene prendas asignadas.",
  invalid_input: "Categoría inválida.",
  save_failed: "No se pudo completar la operación.",
};

export default async function AdminCategoriesPage({
  searchParams,
}: {
  searchParams?: Promise<{ ok?: string; error?: string }>;
}) {
  await requireAdmin();
  const sp = (await searchParams) ?? {};

  if (!db) {
    return (
      <div className="glass-surface mx-auto max-w-2xl rounded-xl p-8 text-center">
        <h1 className="font-display text-2xl font-bold">Modo sin base de datos</h1>
        <p className="mt-3 text-ink/75">Configura <code>DATABASE_URL</code> para administrar categorías.</p>
      </div>
    );
  }

  const [categories, availableMedia] = await Promise.all([
    getAdminCategories(),
    listWorkshopMediaPaths(),
  ]);

  const okMessage = sp.ok === "deleted" ? "Categoría eliminada correctamente." : undefined;
  const errorMessage =
    sp.error && Object.hasOwn(ERROR_MESSAGES, sp.error) ? ERROR_MESSAGES[sp.error] : undefined;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-ink">Categorías del catálogo</h1>
        <p className="text-sm text-ink/75">
          Organiza las líneas visibles en portada, filtros de tienda y mapa del sitio.
        </p>
      </div>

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

      <CategoryManager
        categories={categories}
        availableMedia={availableMedia}
        allowLocalUpload={process.env.NODE_ENV !== "production"}
      />
    </div>
  );
}
