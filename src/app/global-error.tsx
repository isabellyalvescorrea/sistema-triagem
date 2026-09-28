"use client";

import "./globals.css";

/**
 * Erro fatal (substitui o layout raiz). Existe também para não cair na página de erro padrão
 * do Next.js, que usa <style> inline e seria bloqueada pela CSP.
 */
export default function ErroGlobal({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="pt-BR" className="h-full antialiased">
      <body className="flex min-h-full flex-col">
        <main className="flex flex-1 items-center justify-center px-4 py-10 sm:px-6">
          <div className="w-full max-w-sm text-center">
            <h1 className="text-2xl font-semibold tracking-tight">Algo deu errado</h1>
            <p className="mt-2 text-sm leading-relaxed text-texto-suave">
              O painel encontrou um erro inesperado. Tente de novo; se persistir, confira os logs na Vercel.
            </p>
            <button
              type="button"
              onClick={reset}
              className="mt-6 inline-flex h-11 items-center justify-center rounded-xl bg-destaque px-5 text-sm font-semibold text-destaque-contraste shadow-cartao transition-[background-color,box-shadow] duration-150 hover:bg-destaque-hover hover:shadow-cartao-elevado"
            >
              Tentar de novo
            </button>
          </div>
        </main>
      </body>
    </html>
  );
}
