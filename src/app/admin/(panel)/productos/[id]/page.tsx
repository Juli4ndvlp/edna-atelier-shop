import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ProductForm } from "@/components/admin/ProductForm";
import { db } from "@/db";
import { getAdminCategories, getAdminProductById } from "@/lib/admin-catalog";
import { requireAdmin } from "@/lib/admin-auth";
import { listWorkshopMediaPaths } from "@/lib/admin-media";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Editar prenda",
  robots: { index: false, follow: false },
};

const ERROR_MESSAGES: Record<string, string> = {
  product_in_active_orders:
    "No se puede eliminar esta prenda porque tiene pedidos en curso (pendiente, WhatsApp, pagado o enviado).",
  save_failed: "No se pudo completar la operación sobre la prenda.",
};

export default async function AdminEditProductPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams?: Promise<{ ok?: string; error?: string }>;
}) {
  await requireAdmin();
  const [{ id }, sp] = await Promise.all([
    params,
    searchParams ?? Promise.resolve({} as { ok?: string; error?: string }),
  ]);

  if (!db) {
    return (
      <div className="glass-surface mx-auto max-w-2xl rounded-xl p-8 text-center">
        <h1 className="font-display text-2xl font-bold">Modo sin base de datos</h1>
        <p className="mt-3 text-ink/75">Configura <code>DATABASE_URL</code> para editar prendas.</p>
      </div>
    );
  }

  const productId = Number.parseInt(id, 10);
  if (!Number.isInteger(productId) || productId <= 0) notFound();

  const [product, categories, availableMedia] = await Promise.all([
    getAdminProductById(productId),
    getAdminCategories(),
    listWorkshopMediaPaths(),
  ]);

  if (!product) notFound();

  const okMessage = sp.ok === "created" ? "Prenda creada y publicada en el catálogo." : undefined;
  const errorMessage =
    sp.error && Object.hasOwn(ERROR_MESSAGES, sp.error) ? ERROR_MESSAGES[sp.error] : undefined;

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

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-olive">
            ID #{product.id} · {product.categoryName}
          </p>
          <h1 className="font-display text-2xl font-bold text-ink">{product.name}</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href={`/admin/productos/nuevo?duplicar=${product.id}`}
            className="btn-outline !px-3.5 !py-1.5 text-sm"
          >
            Duplicar prenda
          </Link>
          <Link
            href={`/producto/${product.slug}`}
            className="btn-outline !px-3.5 !py-1.5 text-sm"
          >
            Ver en tienda →
          </Link>
        </div>
      </div>

      <ProductForm
        mode="edit"
        categories={categories}
        availableMedia={availableMedia}
        allowLocalUpload={process.env.NODE_ENV !== "production"}
        initialProduct={product}
      />
    </div>
  );
}
