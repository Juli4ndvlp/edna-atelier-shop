import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { headers } from "next/headers";
import { Fraunces, IBM_Plex_Mono, Inter } from "next/font/google";
import { CookieBanner } from "@/components/CookieBanner";
import { GoogleAnalytics } from "@/components/GoogleAnalytics";
import { Footer } from "@/components/Footer";
import { Header } from "@/components/Header";
import { WhatsAppButton } from "@/components/WhatsAppButton";
import { SITE_DESCRIPTION, SITE_NAME, SITE_TAGLINE, getSiteUrl } from "@/lib/site";
import "./globals.css";

const displayFont = Fraunces({
  subsets: ["latin"],
  variable: "--font-display",
  display: "swap",
  weight: ["400", "500", "600", "700"],
});

const bodyFont = Inter({
  subsets: ["latin"],
  variable: "--font-body",
  display: "swap",
  weight: ["400", "500", "600", "700"],
});

const monoFont = IBM_Plex_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
  display: "swap",
  weight: ["400", "500"],
});

const siteUrl = getSiteUrl();

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#712b3b",
};

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: `${SITE_NAME} · Pijamas, Buzos y Remates en Bogotá (San Victorino)`,
    template: `%s · ${SITE_NAME}`,
  },
  description: SITE_DESCRIPTION,
  applicationName: SITE_NAME,
  alternates: { canonical: siteUrl },
  keywords: [
    "EDNA ATELIER",
    "pijamas Bogotá",
    "buzos San Victorino",
    "remates San Victorino",
    "pijamas al por mayor Bogotá",
    "chaquetas Bogotá",
    "buzos perchados Bogotá",
    "taller de confección San Victorino",
    "pijamas en satín Colombia",
    "ropa cómoda Bogotá",
  ],
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  openGraph: {
    type: "website",
    locale: "es_CO",
    siteName: SITE_NAME,
    title: `${SITE_NAME} · ${SITE_TAGLINE}`,
    description: SITE_DESCRIPTION,
    url: siteUrl,
    images: [{ url: "/opengraph-image", width: 1200, height: 630, alt: `${SITE_NAME} - ${SITE_TAGLINE}` }],
  },
  twitter: {
    card: "summary_large_image",
    title: `${SITE_NAME} · ${SITE_TAGLINE}`,
    description: SITE_DESCRIPTION,
    images: ["/twitter-image"],
  },
  category: "fashion",
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  // Nonce CSP requires request-time rendering so Next can nonce its inline bootstrap scripts.
  const requestHeaders = await headers();
  const nonce = requestHeaders.get("x-nonce");
  const isAdminRoute = requestHeaders.get("x-pathname")?.startsWith("/admin") ?? false;
  const rawMeasurementId = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID ?? "";
  const measurementId = /^G-[A-Z0-9]+$/.test(rawMeasurementId) ? rawMeasurementId : "";

  return (
    <html lang="es-CO" data-scroll-behavior="smooth" className={`${displayFont.variable} ${bodyFont.variable} ${monoFont.variable}`}>
      {/* ColorZilla (y extensiones similares) inyectan atributos en <body> antes de la hidratación. */}
      <body className="flex min-h-screen flex-col" suppressHydrationWarning>
        <a
          href="#contenido"
          className="sr-only fixed left-4 top-4 z-[100] rounded-md bg-burgundy px-4 py-3 font-semibold text-white focus:not-sr-only"
        >
          Saltar al contenido
        </a>
        {!isAdminRoute && <Header />}
        {isAdminRoute ? (
          children
        ) : (
          <main id="contenido" className="flex-1 pt-20 sm:pt-24">
            {children}
          </main>
        )}
        {!isAdminRoute && (
          <>
            <Footer />
            <WhatsAppButton />
            <CookieBanner />
            {measurementId && <GoogleAnalytics measurementId={measurementId} nonce={nonce} />}
          </>
        )}
      </body>
    </html>
  );
}
