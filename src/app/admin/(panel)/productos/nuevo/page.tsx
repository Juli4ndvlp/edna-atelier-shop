import Link from "next/link";
import type { Metadata } from "next";
import { ProductForm } from "@/components/admin/ProductForm";
import { db } from "@/db";
import { getAdminCategories, getAdminProductById } from "@/lib/admin-catalog";
import { requireAdmin } from "@/lib/admin-auth";
import { listWorkshopMediaPaths } from "@/lib/admin-media";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Nueva prenda",
  robots: { index: false, follow: false },
};

export default async function AdminNewProductPage({
  searchParams,
}: {
  searchParams?: Promise<{ duplicar?: string }>;
}) {
  await requireAdmin();
  const sp = (await searchParams) ?? {};

  if (!db) {
    return (
      <div className="glass-surface mx-auto max-w-2xl rounded-xl p-8 text-center">
        <h1 className="font-display text-2xl font-bold">Modo sin base de datos</h1>
        <p className="mt-3 text-ink/75">
          Configura <code>DATABASE_URL</code> antes de crear prendas.
        </p>
      </div>
    );
  }

  const dupId = Number.parseInt(sp.duplicar ?? "", 10);
  const [categories, availableMedia, duplicateSource] = await Promise.all([
    getAdminCategories(),
    listWorkshopMediaPaths(),
    Number.isInteger(dupId) && dupId > 0 ? getAdminProductById(dupId) : Promise.resolve(null),
  ]);

  if (categories.length === 0) {
    return (
      <div className="glass-surface mx-auto max-w-2xl rounded-xl p-8 text-center">
        <h1 className="font-display text-2xl font-bold">Crea primero una categoría</h1>
        <p className="mt-2 text-sm text-ink/75">
          Cada prenda pertenece a una línea del catálogo (Pijamas, Buzos, Chaquetas, etc.).
        </p>
        <Link href="/admin/categorias" className="btn-primary mt-5">
          Ir a categorías
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-ink">
            {duplicateSource ? `Duplicar: ${duplicateSource.name}` : "Nueva prenda del taller"}
          </h1>
          <p className="text-sm text-ink/75">
            Define precio, tallas, stock inicial, colores y fotografías para publicarla en la tienda.
          </p>
        </div>
        <Link href="/admin/productos" className="btn-outline !px-3.5 !py-1.5 text-sm">
          ← Volver a productos
        </Link>
      </div>

      <ProductForm
        mode="create"
        categories={categories}
        availableMedia={availableMedia}
        allowLocalUpload={process.env.NODE_ENV !== "production"}
        initialProduct={duplicateSource}
        isDuplicateTemplate={Boolean(duplicateSource)}
      />
    </div>
  );
}
