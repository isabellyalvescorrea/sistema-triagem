import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Página não encontrada",
};

export default function NaoEncontrada() {
  return (
    <main className="flex flex-1 items-center justify-center px-4 py-10 sm:px-6">
      <div className="w-full max-w-sm text-center">
        <p className="font-mono text-sm font-medium text-destaque">404</p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight">Página não encontrada</h1>
        <p className="mt-2 text-sm leading-relaxed text-texto-suave">
          O endereço pode estar errado, ou a oportunidade já saiu do radar (os registros ficam guardados por 60 dias).
        </p>
        <Link
          href="/"
          className="mt-6 inline-flex h-11 items-center justify-center rounded-xl bg-destaque px-5 text-sm font-semibold text-destaque-contraste shadow-cartao transition-[background-color,box-shadow] duration-150 hover:bg-destaque-hover hover:shadow-cartao-elevado"
        >
          Voltar ao painel
        </Link>
      </div>
    </main>
  );
}
