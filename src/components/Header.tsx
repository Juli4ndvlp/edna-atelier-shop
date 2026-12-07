"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import { useCart } from "@/lib/cart";

const links = [
  { href: "/tienda", label: "Catálogo", match: (p: string, sp: URLSearchParams) => p === "/tienda" && !sp.get("categoria") && sp.get("ofertas") !== "1" },
  { href: "/tienda?categoria=pijamas", label: "Pijamas", match: (p: string, sp: URLSearchParams) => p === "/tienda" && sp.get("categoria") === "pijamas" },
  { href: "/tienda?categoria=buzos", label: "Buzos", match: (p: string, sp: URLSearchParams) => p === "/tienda" && (sp.get("categoria") === "buzos" || sp.get("categoria") === "sudaderas") },
  { href: "/tienda?categoria=chaquetas", label: "Chaquetas", match: (p: string, sp: URLSearchParams) => p === "/tienda" && sp.get("categoria") === "chaquetas" },
  { href: "/tienda?ofertas=1", label: "Remates", match: (p: string, sp: URLSearchParams) => p === "/tienda" && sp.get("ofertas") === "1" },
] as const;

function DesktopNavLinks({ pathname }: { pathname: string }) {
  const searchParams = useSearchParams();

  return (
    <nav
      aria-label="Navegación principal"
      className="ml-3 hidden items-center gap-1 text-sm font-medium lg:flex"
    >
      {links.map((l) => {
        const isCurrent = l.match(pathname, searchParams);
        return (
          <Link
            key={l.href}
            href={l.href}
            aria-current={isCurrent ? "page" : undefined}
            className={`inline-flex min-h-11 items-center whitespace-nowrap rounded-lg px-3.5 transition duration-200 hover:-translate-y-0.5 hover:bg-white/80 hover:text-olive ${
              isCurrent ? "font-semibold text-olive underline decoration-olive/50 underline-offset-8" : "text-ink/90"
            }`}
          >
            {l.label}
          </Link>
        );
      })}
    </nav>
  );
}

function MobileNavLinks({
  pathname,
  onNavigate,
}: {
  pathname: string;
  onNavigate: () => void;
}) {
  const searchParams = useSearchParams();

  return (
    <nav aria-label="Menú móvil" className="flex flex-col gap-1">
      {links.map((l) => {
        const isCurrent = l.match(pathname, searchParams);
        return (
          <Link
            key={l.href}
            href={l.href}
            aria-current={isCurrent ? "page" : undefined}
            onClick={onNavigate}
            className={`flex min-h-11 items-center justify-between rounded-lg px-3.5 py-2 text-base font-medium transition hover:bg-white/70 ${
              isCurrent ? "bg-white/75 font-semibold text-olive" : "text-ink"
            }`}
          >
            <span>{l.label}</span>
            <span aria-hidden="true" className="text-olive">
              →
            </span>
          </Link>
        );
      })}
    </nav>
  );
}

export function Header() {
  const { count } = useCart();
  const router = useRouter();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const searchButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open && !searchOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        const wasMenu = open;
        const wasSearch = searchOpen;
        setOpen(false);
        setSearchOpen(false);
        if (wasSearch) searchButtonRef.current?.focus();
        else if (wasMenu) menuButtonRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, searchOpen]);

  if (pathname.startsWith("/admin")) return null;

  function onSearch(e: React.FormEvent) {
    e.preventDefault();
    const q = query.trim();
    setOpen(false);
    setSearchOpen(false);
    router.push(q ? `/tienda?q=${encodeURIComponent(q)}` : "/tienda");
  }

  return (
    <header className="pointer-events-none fixed inset-x-0 top-3 z-50 px-3 sm:top-4 sm:px-6">
      <div className="pointer-events-auto mx-auto max-w-6xl">
        {/* Barra principal flotante Liquid Glass */}
        <div className="glass-float flex items-center gap-2 rounded-xl px-3 py-1.5 transition-all duration-300 sm:gap-4 sm:px-5">
          <button
            ref={menuButtonRef}
            type="button"
            className="grid min-h-11 min-w-11 shrink-0 place-items-center rounded-lg text-ink transition hover:bg-white/70 active:scale-95 lg:hidden"
            aria-label={open ? "Cerrar menú" : "Abrir menú"}
            aria-expanded={open}
            aria-controls={open ? "menu-movil" : undefined}
            onClick={() => {
              setOpen((v) => !v);
              setSearchOpen(false);
            }}
          >
            <svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              {open ? (
                <path d="M6 6l12 12M18 6L6 18" strokeLinecap="round" />
              ) : (
                <path d="M4 7h16M4 12h16M4 17h16" strokeLinecap="round" />
              )}
            </svg>
          </button>

          <Link
            href="/"
            className="font-display inline-flex min-h-11 shrink-0 items-center whitespace-nowrap text-lg font-bold tracking-tight text-ink transition hover:opacity-85 sm:text-2xl"
          >
            EDNA <span className="ml-1.5 text-olive">ATELIER</span>
          </Link>

          <Suspense
            fallback={
              <nav aria-label="Navegación principal" className="ml-3 hidden items-center gap-1 text-sm font-medium lg:flex">
                {links.map((l) => (
                  <Link
                    key={l.href}
                    href={l.href}
                    className="inline-flex min-h-11 items-center whitespace-nowrap rounded-lg px-3.5 text-ink/90"
                  >
                    {l.label}
                  </Link>
                ))}
              </nav>
            }
          >
            <DesktopNavLinks pathname={pathname} />
          </Suspense>

          <form onSubmit={onSearch} className="ml-auto hidden w-52 lg:block">
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar pijama, buzo..."
              className="input !min-h-11 !rounded-lg !border-white/80 !bg-white/70 !py-1.5 !text-sm focus:!bg-white"
              aria-label="Buscar prendas"
            />
          </form>

          <div className="ml-auto flex items-center gap-1 lg:ml-0">
            <button
              ref={searchButtonRef}
              type="button"
              className="grid min-h-11 min-w-11 place-items-center rounded-lg text-ink transition hover:bg-white/70 active:scale-95 lg:hidden"
              aria-label={searchOpen ? "Cerrar buscador" : "Buscar prendas"}
              aria-expanded={searchOpen}
              aria-controls={searchOpen ? "buscar-movil" : undefined}
              onClick={() => {
                setSearchOpen((v) => !v);
                setOpen(false);
              }}
            >
              <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="11" cy="11" r="7" />
                <path d="m20 20-3.5-3.5" strokeLinecap="round" />
              </svg>
            </button>

            <Link
              href="/carrito"
              className="relative grid min-h-11 min-w-11 place-items-center rounded-lg text-ink transition hover:-translate-y-0.5 hover:bg-white/80 active:scale-95"
              aria-label={`Carrito (${count} artículos)`}
            >
              <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                <path d="M6 7h12l-1 13H7L6 7Z" strokeLinejoin="round" />
                <path d="M9 7a3 3 0 0 1 6 0" strokeLinecap="round" />
              </svg>
              {count > 0 && (
                <span className="absolute right-0.5 top-0.5 grid h-5 min-w-5 place-items-center rounded-md border border-ink bg-burgundy px-1 text-[11px] font-bold text-white shadow">
                  {count}
                </span>
              )}
            </Link>
          </div>
        </div>

        {/* Panel flotante de búsqueda móvil */}
        {searchOpen && (
          <div id="buscar-movil" className="glass-surface mt-2 rounded-xl p-3 lg:hidden">
            <form onSubmit={onSearch} className="flex gap-2">
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar pijamas, buzos, remates..."
                className="input min-w-0 flex-1 !rounded-lg"
                aria-label="Buscar prendas"
                autoFocus
              />
              <button type="submit" className="btn-primary shrink-0 !px-5">
                Buscar
              </button>
              <button
                type="button"
                onClick={() => {
                  setSearchOpen(false);
                  searchButtonRef.current?.focus();
                }}
                aria-label="Cerrar buscador"
                className="btn-outline shrink-0 !px-3"
              >
                ×
              </button>
            </form>
          </div>
        )}

        {/* Menú flotante móvil y tablet */}
        {open && (
          <div id="menu-movil" className="glass-surface mt-2 rounded-xl p-4 lg:hidden">
            <form onSubmit={onSearch} className="mb-3">
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar pijamas, buzos, chaquetas..."
                className="input !rounded-lg"
                aria-label="Buscar prendas"
              />
            </form>
            <Suspense fallback={null}>
              <MobileNavLinks pathname={pathname} onNavigate={() => setOpen(false)} />
            </Suspense>
          </div>
        )}
      </div>
    </header>
  );
}
