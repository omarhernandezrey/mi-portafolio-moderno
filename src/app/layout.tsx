import type { Metadata } from "next";
import { Fraunces, Manrope, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import NavbarLogic from "../components/ui/NavbarLogic";
import ClientProvider from "./ClientProvider";
import { Analytics } from "@vercel/analytics/react";
import WebVitalsReporter from "@/components/analytics/WebVitalsReporter";
import JsonLd from "@/components/seo/JsonLd";
import { BRAND } from "@/lib/seo";
import { LAYOUT_DEFAULTS } from "@/lib/seoHome";
import { buildSiteGraph } from "@/lib/seoSchemas";
import { clientEnv } from "@/config/env";
import { getLocale } from "next-intl/server";
import LocaleSync from "./LocaleSync";

// Display: serif editorial de carácter fuerte para titulares — contraste
// deliberado contra el resto de portafolios dev que usan solo sans genéricas.
const fraunces = Fraunces({
  variable: "--font-display",
  subsets: ["latin", "latin-ext"],
  axes: ["opsz", "SOFT", "WONK"],
  style: ["normal", "italic"],
});

// Body: sans-serif geométrica distintiva (evita Inter/Roboto/Arial/system-ui).
const manrope = Manrope({
  variable: "--font-body",
  subsets: ["latin", "latin-ext"],
});

// Mono: refuerza la identidad "developer" en labels, tags y metadatos.
const jetbrainsMono = JetBrains_Mono({
  variable: "--font-mono",
  subsets: ["latin", "latin-ext"],
});

export const metadata: Metadata = {
  metadataBase: new URL("https://omarhernandezrey.com"),
  title: {
    template: "%s | Omar Hernández Rey",
    default: LAYOUT_DEFAULTS.title,
  },
  description: LAYOUT_DEFAULTS.description,
  verification: {
    google: clientEnv.NEXT_PUBLIC_GSC_VERIFICATION,
    other: {
      'msvalidate.01': "9FF4E37C09A3144997A2E471BF6A2723",
    },
  },
  keywords: LAYOUT_DEFAULTS.keywords,
  authors: [{ name: "Omar Hernández Rey" }],
  creator: "Omar Hernández Rey",
  // Sin `alternates` global: un canonical en el root layout se hereda en toda
  // página sin metadata propia y la canonicaliza al home (des-indexándola).
  // Cada page.tsx declara su propio canonical.
  openGraph: {
    type: "website",
    locale: "es_CO",
    url: "https://omarhernandezrey.com",
    siteName: BRAND,
    title: LAYOUT_DEFAULTS.title,
    description: LAYOUT_DEFAULTS.description,
    images: [
      {
        url: LAYOUT_DEFAULTS.ogImage,
        secureUrl: LAYOUT_DEFAULTS.ogImage,
        width: 1200,
        height: 630,
        alt: LAYOUT_DEFAULTS.ogImageAlt,
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: LAYOUT_DEFAULTS.title,
    description: LAYOUT_DEFAULTS.description,
    images: [LAYOUT_DEFAULTS.ogImage],
  },
  robots: {
    index: true,
    follow: true,
  },
  icons: {
    icon: "/favicon.png",
    apple: "/favicon.png",
  },
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // getLocale() resuelve el locale de la request actual (vía el header que
  // setea el middleware de next-intl) solo para el <html lang>. El resto de
  // la app usa LocaleSync (client, deriva el locale de la URL en vivo) en
  // vez de pasarle el locale al provider aquí — este layout no se
  // vuelve a ejecutar en navegaciones client-side, así que un provider
  // "congelado" con este valor se quedaría desactualizado tras cambiar de
  // idioma con el selector. Ver LocaleSync.tsx.
  const locale = await getLocale();

  return (
    // Las variables de `next/font` van en <html>: `globals.css` arma las
    // familias en `:root` y, si la variable solo existe en <body>, la
    // declaración queda inválida y el cuerpo cae a la fuente por defecto.
    <html
      lang={locale}
      className={`${fraunces.variable} ${manrope.variable} ${jetbrainsMono.variable}`}
      suppressHydrationWarning
    >
      <head>
        <link rel="preconnect" href="https://omarhernandezrey.com" />
        <link rel="dns-prefetch" href="https://api.indexnow.org" />
        <link rel="alternate" type="application/rss+xml" title="Omar Hernández Rey | Blog" href="/feed.xml" />
      </head>
      <body className="antialiased">
        <JsonLd data={buildSiteGraph()} />
        <LocaleSync>
          <ClientProvider>
            <NavbarLogic />
            {children}
            <Analytics />
            <WebVitalsReporter />
          </ClientProvider>
        </LocaleSync>
      </body>
    </html>
  );
}
