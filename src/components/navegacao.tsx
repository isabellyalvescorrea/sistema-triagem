"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { IconeRadar } from "./icone-radar";
import { IconeAjustes, IconeArquivo, IconeInicio, IconeLista, IconePulso, IconeSair } from "./icones";

export type IconeNavegacao = "inicio" | "lista" | "arquivo" | "pulso" | "ajustes";

export interface ItemNavegacao {
  href: string;
  rotulo: string;
  /** Rótulo curto para a barra inferior do celular. */
  rotuloCurto: string;
  icone: IconeNavegacao;
}

export interface GrupoNavegacao {
  titulo: string | null;
  itens: ItemNavegacao[];
}

const ICONES = {
  inicio: IconeInicio,
  lista: IconeLista,
  arquivo: IconeArquivo,
  pulso: IconePulso,
  ajustes: IconeAjustes,
} as const;

function ativo(caminho: string, href: string): boolean {
  return href === "/" ? caminho === "/" : caminho === href || caminho.startsWith(`${href}/`);
}

export function Navegacao({ grupos, acaoSair }: { grupos: GrupoNavegacao[]; acaoSair: () => Promise<void> }) {
  const caminho = usePathname();
  const todos = grupos.flatMap((grupo) => grupo.itens);

  return (
    <>
      {/* Desktop: barra lateral */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-borda bg-superficie lg:flex">
        <Link href="/" className="flex items-center gap-3 px-5 py-5">
          <span className="grid size-10 place-items-center rounded-xl bg-destaque text-destaque-contraste shadow-cartao">
            <IconeRadar className="size-5" />
          </span>
          <span className="font-semibold tracking-tight">Radar de Freelas</span>
        </Link>
        <nav aria-label="Menu principal" className="flex-1 overflow-y-auto px-3 pb-4">
          {grupos.map((grupo, indice) => (
            <div key={grupo.titulo ?? indice} className="mt-2 first:mt-0">
              {grupo.titulo && (
                <p className="px-3 pb-1 pt-3 text-xs font-semibold uppercase tracking-wider text-texto-suave">{grupo.titulo}</p>
              )}
              <ul className="space-y-0.5">
                {grupo.itens.map((item) => {
                  const Icone = ICONES[item.icone];
                  const atual = ativo(caminho, item.href);
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        aria-current={atual ? "page" : undefined}
                        className={`flex h-11 items-center gap-3 rounded-xl px-3 text-sm font-medium transition-colors ${
                          atual ? "bg-destaque-sutil text-destaque" : "text-texto-suave hover:bg-superficie-sutil hover:text-texto"
                        }`}
                      >
                        <Icone />
                        {item.rotulo}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>
        <form action={acaoSair} className="border-t border-borda p-3">
          <button
            type="submit"
            className="flex h-11 w-full items-center gap-3 rounded-xl px-3 text-sm font-medium text-texto-suave transition-colors hover:bg-superficie-sutil hover:text-texto"
          >
            <IconeSair />
            Sair
          </button>
        </form>
      </aside>

      {/* Celular: barra inferior */}
      <nav
        aria-label="Menu principal"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-borda bg-superficie/95 pb-[env(safe-area-inset-bottom)] backdrop-blur supports-[backdrop-filter]:bg-superficie/85 lg:hidden"
      >
        <ul className="mx-auto grid max-w-lg" style={{ gridTemplateColumns: `repeat(${todos.length}, minmax(0, 1fr))` }}>
          {todos.map((item) => {
            const Icone = ICONES[item.icone];
            const atual = ativo(caminho, item.href);
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={atual ? "page" : undefined}
                  className={`flex min-h-14 flex-col items-center justify-center gap-0.5 px-1 text-[0.7rem] font-medium transition-colors ${
                    atual ? "text-destaque" : "text-texto-suave hover:text-texto"
                  }`}
                >
                  <span className={`grid h-7 w-12 place-items-center rounded-full transition-colors ${atual ? "bg-destaque-sutil" : ""}`}>
                    <Icone />
                  </span>
                  {item.rotuloCurto}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </>
  );
}
