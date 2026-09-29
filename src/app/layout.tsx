import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { COOKIE_TEMA, COR_FUNDO_TEMA, atributoTema, lerTema } from "@/tema";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: {
    default: "Radar de Freelas",
    template: "%s · Radar de Freelas",
  },
  description: "Triagem pessoal de oportunidades freelance.",
  applicationName: "Radar de Freelas",
  robots: { index: false, follow: false },
  manifest: "/manifest.webmanifest",
  icons: {
    // O /favicon.ico (src/app/favicon.ico) entra sozinho; o SVG fica nítido em telas densas.
    icon: [{ url: "/icons/icone.svg", type: "image/svg+xml" }],
    apple: [{ url: "/icons/icone-apple-180.png", sizes: "180x180" }],
  },
  appleWebApp: { capable: true, title: "Radar", statusBarStyle: "black-translucent" },
  formatDetection: { telephone: false },
};

/** A barra de status do celular acompanha o tema escolhido (escuro por padrão). */
export async function generateViewport(): Promise<Viewport> {
  const tema = lerTema((await cookies()).get(COOKIE_TEMA)?.value);
  return {
    width: "device-width",
    initialScale: 1,
    viewportFit: "cover",
    themeColor: COR_FUNDO_TEMA[tema],
    colorScheme: tema === "claro" ? "light" : "dark",
  };
}

export default async function RootLayout({ children }: LayoutProps<"/">) {
  // Renderização sempre dinâmica: a CSP usa um nonce novo por requisição (ver src/proxy.ts),
  // e páginas estáticas teriam scripts sem nonce, bloqueados pelo navegador.
  await connection();
  const tema = lerTema((await cookies()).get(COOKIE_TEMA)?.value);

  return (
    <html
      lang="pt-BR"
      data-theme={atributoTema(tema)}
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
