"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";

export type HeroSlide = {
  src: string;
  alt: string;
  label: string;
  detail: string;
  href: string;
};

const AUTOPLAY_MS = 4500;

function subscribeReducedMotion(onStoreChange: () => void) {
  const query = window.matchMedia("(prefers-reduced-motion: reduce)");
  query.addEventListener?.("change", onStoreChange);
  return () => query.removeEventListener?.("change", onStoreChange);
}

function getReducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function getServerReducedMotion() {
  return false;
}

export function HeroSlideshow({ slides }: { slides: HeroSlide[] }) {
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  const [inView, setInView] = useState(true);
  const reducedMotion = useSyncExternalStore(
    subscribeReducedMotion,
    getReducedMotion,
    getServerReducedMotion,
  );
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const root = rootRef.current;
    if (!root || !("IntersectionObserver" in window)) return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) setInView(entry.isIntersecting);
      },
      { threshold: 0.25 },
    );
    observer.observe(root);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (slides.length < 2 || paused || !inView || reducedMotion) return;
    const timer = window.setInterval(() => {
      if (document.hidden) return;
      setActive((current) => (current + 1) % slides.length);
    }, AUTOPLAY_MS);
    return () => window.clearInterval(timer);
  }, [slides.length, paused, inView, reducedMotion, active]);

  if (slides.length === 0) return null;

  const go = (direction: 1 | -1) =>
    setActive((current) => (current + direction + slides.length) % slides.length);

  return (
    <div
      ref={rootRef}
      role="region"
      aria-roledescription="Carrusel"
      aria-label="Prendas destacadas de EDNA ATELIER"
      className="group relative"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <div className="glass-card relative aspect-[5/6] overflow-hidden rounded-xl p-2 min-[420px]:aspect-[4/5]">
        <div className="relative h-full w-full overflow-hidden rounded-lg bg-surface-muted">
          {slides.map((slide, index) => {
            const isActive = index === active;
            return (
              <Link
                key={slide.src}
                href={slide.href}
                tabIndex={isActive ? 0 : -1}
                aria-label={`Ver ${slide.label} en la tienda`}
                aria-hidden={!isActive}
                className={`absolute inset-0 transition-opacity duration-700 ${
                  isActive ? "opacity-100" : "pointer-events-none opacity-0"
                }`}
              >
                <Image
                  src={slide.src}
                  alt={slide.alt}
                  fill
                  priority={index === 0}
                  fetchPriority={index === 0 ? "high" : undefined}
                  sizes="(max-width: 767px) calc(100vw - 2.5rem), (max-width: 1024px) 42vw, 448px"
                  className="object-cover object-[center_top]"
                />
              </Link>
            );
          })}

          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-2/5 bg-gradient-to-t from-ink/80 via-ink/30 to-transparent"
          />

          <span className="absolute left-3 top-3 z-20 rounded-md border border-white/30 bg-burgundy px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider text-white shadow-md">
            Ofertas imperdibles
          </span>

          {slides.map((slide, index) => (
            <div
              key={`${slide.src}-caption`}
              aria-hidden="true"
              className={`pointer-events-none absolute inset-x-0 bottom-[4.25rem] z-20 px-4 text-white transition-opacity duration-500 ${
                index === active ? "opacity-100" : "opacity-0"
              }`}
            >
              <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-brass-light">
                {slide.detail}
              </p>
              <p className="font-display mt-1 text-xl font-bold leading-tight sm:text-2xl">
                {slide.label}
              </p>
            </div>
          ))}

          <div className="absolute inset-x-3 bottom-3 z-30 flex items-end justify-between gap-3">
            <div className="flex items-center" role="group" aria-label="Elegir prenda destacada">
              {slides.map((slide, index) => (
                <button
                  key={slide.src}
                  type="button"
                  onClick={() => setActive(index)}
                  aria-label={`Ver ${slide.label}`}
                  aria-current={index === active ? "true" : undefined}
                  className="grid h-11 w-8 place-items-center rounded-md focus-visible:outline-white"
                >
                  <span
                    aria-hidden="true"
                    className={`h-2 rounded-full transition-all duration-300 ${
                      index === active ? "w-7 bg-white" : "w-2 bg-white/55"
                    }`}
                  />
                </button>
              ))}
            </div>
            <div className="flex shrink-0 gap-2">
              <button
                type="button"
                onClick={() => go(-1)}
                aria-label="Prenda anterior"
                className="glass-pill grid h-11 w-11 place-items-center rounded-full text-lg text-ink"
              >
                <span aria-hidden="true">←</span>
              </button>
              <button
                type="button"
                onClick={() => go(1)}
                aria-label="Prenda siguiente"
                className="glass-pill grid h-11 w-11 place-items-center rounded-full text-lg text-ink"
              >
                <span aria-hidden="true">→</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
