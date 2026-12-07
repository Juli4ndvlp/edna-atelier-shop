import Link from "next/link";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { AdminNav } from "@/components/admin/AdminNav";
import { requireAdmin } from "@/lib/admin-auth";
import { logoutAction } from "../actions";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: {
    default: "Administración · Taller",
    template: "%s · Taller · EDNA ATELIER",
  },
  robots: { index: false, follow: false },
};

export default async function AdminPanelLayout({ children }: { children: ReactNode }) {
  await requireAdmin();

  return (
    <div className="min-h-screen">
      <header className="glass-surface border-b border-ink/15">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-baseline gap-2">
              <Link href="/admin" className="font-display text-2xl font-bold text-ink">
                EDNA <span className="text-olive">ATELIER</span>
              </Link>
              <span className="text-sm font-medium text-ink/75">Taller · Administración</span>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-sm">
              <Link
                href="/admin/productos/nuevo"
                className="btn-primary !px-3.5 !py-1.5 text-xs sm:text-sm"
              >
                + Nueva prenda
              </Link>
              <Link
                href="/"
                className="inline-flex min-h-11 items-center font-medium text-ink underline underline-offset-4 hover:text-olive"
              >
                Ver tienda
              </Link>
              <form action={logoutAction}>
                <button
                  type="submit"
                  className="min-h-11 rounded-md border border-ink/30 bg-white/75 px-4 py-1.5 font-semibold text-ink transition hover:bg-ink hover:text-white"
                >
                  Salir
                </button>
              </form>
            </div>
          </div>
          <AdminNav />
        </div>
      </header>
      <main id="contenido" className="mx-auto w-full max-w-6xl flex-1 space-y-8 px-4 py-8">
        {children}
      </main>
    </div>
  );
}
