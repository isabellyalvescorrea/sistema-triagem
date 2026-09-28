import Link from "next/link";
import type { OportunidadeResumo } from "@/core/db/painel";
import { formatarOrcamento, tempoDesde } from "@/core/formato";
import { IconeAlerta, IconeMoeda, IconePessoas, IconeRelogio } from "./icones";
import { Nota } from "./nota";
import { ROTULO_STATUS, ROTULO_VEREDITO, nomeFonte } from "./rotulos";

const COR_VEREDITO = {
  encaixa: "bg-nota-alta-fundo text-nota-alta",
  talvez: "bg-nota-media-fundo text-nota-media",
  nao_encaixa: "bg-superficie-sutil text-texto-suave",
} as const;

export function Etiqueta({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${className}`}>{children}</span>
  );
}

/** Card de oportunidade (CLAUDE.md, seção 12, tela 2). O card inteiro é o link para o detalhe. */
export function CartaoOportunidade({
  oportunidade,
  agora,
  mostrarMotivo = false,
}: {
  oportunidade: OportunidadeResumo;
  agora: Date;
  mostrarMotivo?: boolean;
}) {
  const o = oportunidade;
  const concorrencia = [
    o.numPropostas !== null ? `${o.numPropostas} ${o.numPropostas === 1 ? "proposta" : "propostas"}` : null,
    o.numInteressados !== null ? `${o.numInteressados} interessados` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <article className="group relative rounded-2xl border border-borda bg-superficie p-4 shadow-cartao transition-[box-shadow,border-color,transform] duration-200 focus-within:border-destaque hover:-translate-y-0.5 hover:border-texto-suave/40 hover:shadow-cartao-elevado motion-reduce:hover:translate-y-0 sm:p-5">
      <div className="flex items-start gap-3.5">
        <Nota valor={o.nota} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5 text-xs text-texto-suave">
            <span className="font-medium text-texto">{nomeFonte(o.fonte)}</span>
            {o.publicadoEm && (
              <>
                <span aria-hidden="true">·</span>
                <span>{tempoDesde(o.publicadoEm, agora)}</span>
              </>
            )}
            {o.veredito && <Etiqueta className={COR_VEREDITO[o.veredito]}>{ROTULO_VEREDITO[o.veredito]}</Etiqueta>}
            {o.status !== "nova" && <Etiqueta className="bg-superficie-sutil text-texto-suave">{ROTULO_STATUS[o.status]}</Etiqueta>}
          </div>

          <h3 className="mt-1.5 text-[0.95rem] font-semibold leading-snug text-texto sm:text-base">
            <Link
              href={`/oportunidades/${o.id}`}
              className="after:absolute after:inset-0 after:rounded-2xl focus-visible:outline-none"
            >
              {o.titulo}
            </Link>
          </h3>

          {(mostrarMotivo ? o.motivo : o.escopoResumido) && (
            <p className="mt-1 line-clamp-2 text-sm leading-relaxed text-texto-suave">
              {mostrarMotivo ? o.motivo : o.escopoResumido}
            </p>
          )}

          <dl className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-texto-suave">
            {concorrencia && (
              <div className="flex items-center gap-1.5">
                <dt className="sr-only">Concorrência</dt>
                <IconePessoas tamanho="size-4" />
                <dd>{concorrencia}</dd>
              </div>
            )}
            <div className="flex items-center gap-1.5">
              <dt className="sr-only">Orçamento</dt>
              <IconeMoeda tamanho="size-4" />
              <dd>{formatarOrcamento(o.orcamento)}</dd>
            </div>
            {o.publicadoEm && (
              <div className="flex items-center gap-1.5 sm:hidden">
                <dt className="sr-only">Publicado</dt>
                <IconeRelogio tamanho="size-4" />
                <dd>{tempoDesde(o.publicadoEm, agora)}</dd>
              </div>
            )}
          </dl>

          {o.alertas.length > 0 && (
            <ul className="mt-3 flex flex-wrap gap-1.5" aria-label="Alertas">
              {o.alertas.map((alerta) => (
                <li key={alerta}>
                  <Etiqueta className="bg-nota-media-fundo text-nota-media">
                    <IconeAlerta tamanho="size-3.5" />
                    {alerta}
                  </Etiqueta>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </article>
  );
}
