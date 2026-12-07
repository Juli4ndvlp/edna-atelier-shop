import Link from "next/link";
import { CookieSettingsButton } from "@/components/CookieSettingsButton";
import { FooterNewsletterForm } from "@/components/FooterNewsletterForm";
import { buildSafeWhatsAppUrl, formatSupportWhatsAppMessage } from "@/lib/whatsapp";

export function Footer() {
  const supportWhatsAppUrl = buildSafeWhatsAppUrl(formatSupportWhatsAppMessage());

  return (
    <footer className="mt-20 border-t border-white/15 bg-ink text-white">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-14 sm:px-6 md:grid-cols-4">
        <div className="md:col-span-2">
          <p className="font-display text-3xl font-bold tracking-tight">
            EDNA <span className="text-brass">ATELIER</span>
          </p>
          <p className="mt-3 max-w-md text-sm leading-relaxed text-white/85">
            Taller de confección en Bogotá (sector San Victorino). Pijamas, buzos perchados y
            chaquetas al detal y por mayor, con remates semanales y atención directa por WhatsApp.
          </p>
          <FooterNewsletterForm />
        </div>

        <div>
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-white/80">
            Colección Bogotá
          </h2>
          <ul className="space-y-1 text-sm text-white/90">
            <li>
              <Link href="/tienda?categoria=pijamas" className="inline-flex min-h-11 items-center hover:text-brass">
                Pijamas en Bogotá
              </Link>
            </li>
            <li>
              <Link href="/tienda?categoria=buzos" className="inline-flex min-h-11 items-center hover:text-brass">
                Buzos y Hoodies
              </Link>
            </li>
            <li>
              <Link href="/tienda?categoria=chaquetas" className="inline-flex min-h-11 items-center hover:text-brass">
                Chaquetas
              </Link>
            </li>
            <li>
              <Link href="/tienda?ofertas=1" className="inline-flex min-h-11 items-center hover:text-brass">
                Remates San Victorino
              </Link>
            </li>
          </ul>
        </div>

        <div>
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-white/80">
            Taller y Legal
          </h2>
          <ul className="space-y-1 text-sm text-white/90">
            <li>
              {supportWhatsAppUrl ? (
                <a
                  href={supportWhatsAppUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-11 items-center underline underline-offset-4 hover:text-brass"
                >
                  WhatsApp Ventas y Mayoristas
                </a>
              ) : (
                <span className="inline-flex min-h-11 items-center text-brass">
                  WhatsApp pendiente de configurar
                </span>
              )}
            </li>
            <li>
              <Link href="/privacidad" className="inline-flex min-h-11 items-center hover:text-brass">
                Política de Privacidad
              </Link>
            </li>
            <li>
              <Link href="/terminos" className="inline-flex min-h-11 items-center hover:text-brass">
                Términos y Condiciones
              </Link>
            </li>
            <li>
              <Link href="/cookies" className="inline-flex min-h-11 items-center hover:text-brass">
                Política de Cookies
              </Link>
            </li>
            <li>
              <CookieSettingsButton />
            </li>
          </ul>
        </div>
      </div>

      <div className="border-t border-white/15 px-4 pb-24 pt-5 text-center text-xs text-white/80 lg:pb-10">
        © {new Date().getFullYear()} EDNA ATELIER · Taller de confección en Bogotá, Colombia · Sector
        San Victorino · Envíos a todo el país.
      </div>
    </footer>
  );
}
