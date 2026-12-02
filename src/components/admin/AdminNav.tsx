"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/admin", label: "Pedidos", match: (p: string) => p === "/admin" },
  {
    href: "/admin/productos",
    label: "Productos e inventario",
    match: (p: string) => p === "/admin/productos" || p.startsWith("/admin/productos/"),
  },
  {
    href: "/admin/categorias",
    label: "Categorías",
    match: (p: string) => p === "/admin/categorias",
  },
  {
    href: "/admin/actividad",
    label: "Boletín y bitácora",
    match: (p: string) => p === "/admin/actividad",
  },
] as const;

export function AdminNav() {
  const pathname = usePathname() || "/admin";

  return (
    <nav aria-label="Secciones del panel administrativo" className="flex flex-wrap gap-2">
      {LINKS.map((item) => {
        const active = item.match(pathname);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={`inline-flex min-h-11 items-center rounded-md border px-3.5 py-2 text-sm font-semibold transition ${
              active
                ? "border-ink bg-burgundy text-white shadow-xs"
                : "border-ink/20 bg-white/75 text-ink hover:border-ink"
            }`}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
