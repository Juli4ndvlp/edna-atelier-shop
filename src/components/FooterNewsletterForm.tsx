"use client";

import Link from "next/link";
import { useState } from "react";

export function FooterNewsletterForm() {
  const [email, setEmail] = useState("");
  const [acceptedPrivacy, setAcceptedPrivacy] = useState(false);
  const [state, setState] = useState<"idle" | "loading" | "ok" | "error" | "privacy" | "demo">("idle");

  async function subscribe(e: React.FormEvent) {
    e.preventDefault();
    if (!acceptedPrivacy) {
      setState("privacy");
      return;
    }
    setState("loading");
    try {
      const res = await fetch("/api/newsletter", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      if (res.ok) {
        setState("ok");
        setEmail("");
      } else if (res.status === 503) {
        setState("demo");
      } else {
        setState("error");
      }
    } catch {
      setState("error");
    }
  }

  return (
    <>
      <form
        onSubmit={subscribe}
        aria-busy={state === "loading"}
        className="mt-6 max-w-md space-y-3"
      >
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Tu correo para ofertas y catálogos"
            aria-label="Correo para recibir ofertas imperdibles y catálogos"
            className="input !border-white/30 !bg-white/12 !text-white placeholder:text-white/75 focus:!border-brass focus:!bg-white/15"
          />
          <button
            className="btn-primary shrink-0 !border-brass-light/50"
            disabled={state === "loading"}
          >
            {state === "loading" ? "Enviando…" : "Unirme"}
          </button>
        </div>

        <div className="space-y-1 text-xs text-white/85">
          <label
            htmlFor="footer-privacy-consent"
            className="flex min-h-11 cursor-pointer items-center gap-2.5"
          >
            <input
              id="footer-privacy-consent"
              type="checkbox"
              checked={acceptedPrivacy}
              onChange={(e) => setAcceptedPrivacy(e.target.checked)}
              className="h-5 w-5 shrink-0 cursor-pointer accent-brass"
            />
            <span className="leading-relaxed">
              Acepto la Política de Privacidad para recibir novedades y precios de oferta.
            </span>
          </label>
          <Link
            href="/privacidad"
            className="inline-flex min-h-11 items-center pl-7 font-semibold underline underline-offset-4 hover:text-brass"
          >
            Leer Política de Privacidad
          </Link>
        </div>
      </form>

      <div aria-live="polite" aria-atomic="true">
        {state === "loading" && (
          <p className="mt-2 text-sm text-white/85">Enviando la suscripción…</p>
        )}
        {state === "ok" && <p className="mt-2 text-sm text-brass">¡Gracias por suscribirte!</p>}
        {state === "demo" && (
          <p className="mt-2 text-sm text-brass">
            Suscripción disponible al conectar la base de datos.
          </p>
        )}
        {state === "privacy" && (
          <p role="alert" className="mt-2 text-sm text-brass-light">
            Marca la casilla de Política de Privacidad para suscribirte.
          </p>
        )}
        {state === "error" && (
          <p role="alert" className="mt-2 text-sm text-brass-light">
            Revisa tu correo e inténtalo otra vez.
          </p>
        )}
      </div>
    </>
  );
}
