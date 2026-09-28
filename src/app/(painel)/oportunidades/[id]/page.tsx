import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Etiqueta } from "@/components/cartao-oportunidade";
import { Aviso, Secao } from "@/components/estrutura";
import { IconeAlerta, IconeExterno, IconeVoltar } from "@/components/icones";
import { Nota } from "@/components/nota";
import { ROTULO_COMPLEXIDADE, ROTULO_VEREDITO, nomeFonte } from "@/components/rotulos";
import { marcarComoVista, obterOportunidade } from "@/core/db/painel";
import { listarPortfolio } from "@/core/db/portfolio";
import { formatarOrcamento, formatarQuando, tempoDesde } from "@/core/formato";
import { bancoDoPainel } from "@/servidor/banco";
import { AcoesFeedback, AcoesStatus } from "./acoes-oportunidade";
import { GeradorProposta } from "./gerador-proposta";

export const metadata: Metadata = { title: "Oportunidade" };

const COR_VEREDITO = {
  encaixa: "bg-nota-alta-fundo text-nota-alta",
  talvez: "bg-nota-media-fundo text-nota-media",
  nao_encaixa: "bg-superficie-sutil text-texto-suave",
} as const;

function Dado({ rotulo, children }: { rotulo: string; children: React.ReactNode }) {
  return (
    <div className="rounded-xl bg-superficie-sutil px-3.5 py-3">
      <dt className="text-xs text-texto-suave">{rotulo}</dt>
      <dd className="mt-0.5 text-sm font-medium">{children}</dd>
    </div>
  );
}

export default async function PaginaDetalhe({ params }: PageProps<"/oportunidades/[id]">) {
  const { id } = await params;
  const banco = bancoDoPainel();
  if (!banco.ok) return <Aviso tipo="atencao">O banco não está configurado: defina {banco.faltando.join(" e ")}.</Aviso>;

  const oportunidade = await obterOportunidade(banco.db, id);
  if (!oportunidade) notFound();

  if (oportunidade.status === "nova") {
    await marcarComoVista(banco.db, oportunidade.id);
    oportunidade.status = "vista";
  }

  const portfolio = await listarPortfolio(banco.db);
  const caso = portfolio.find((item) => item.slug === oportunidade.casePortfolio) ?? null;
  const agora = new Date();
  const o = oportunidade;
  const analisada = o.status !== "pendente_analise" && o.veredito !== null;
  const voltarPara = o.veredito === "nao_encaixa" ? "/descartadas" : "/oportunidades";

  return (
    <div className="space-y-5">
      <Link
        href={voltarPara}
        className="-ml-2 inline-flex h-11 items-center gap-1 rounded-xl px-2 text-sm font-medium text-texto-suave transition-colors hover:bg-superficie-sutil hover:text-texto"
      >
        <IconeVoltar tamanho="size-4" />
        {o.veredito === "nao_encaixa" ? "Descartadas" : "Oportunidades"}
      </Link>

      <header className="flex items-start gap-4">
        <Nota valor={o.nota} tamanho="lg" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5 text-xs text-texto-suave">
            <span className="font-medium text-texto">{nomeFonte(o.fonte)}</span>
            {o.publicadoEm && (
              <>
                <span aria-hidden="true">·</span>
                <span>publicado {tempoDesde(o.publicadoEm, agora)}</span>
              </>
            )}
            {o.veredito && <Etiqueta className={COR_VEREDITO[o.veredito]}>{ROTULO_VEREDITO[o.veredito]}</Etiqueta>}
          </div>
          <h1 className="mt-1.5 text-xl font-semibold leading-snug tracking-tight sm:text-2xl">{o.titulo}</h1>
        </div>
      </header>

      <a
        href={o.url}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-destaque px-5 text-sm font-semibold text-destaque-contraste shadow-cartao transition-[background-color,box-shadow] hover:bg-destaque-hover hover:shadow-cartao-elevado sm:w-auto"
      >
        Abrir no {nomeFonte(o.fonte)}
        <IconeExterno tamanho="size-4" />
        <span className="sr-only">(abre em nova aba)</span>
      </a>

      {analisada ? (
        <Secao id="analise" titulo="Por que essa nota">
          <p className="text-sm leading-relaxed">{o.motivo}</p>
          {o.escopoResumido && (
            <p className="mt-3 rounded-xl bg-superficie-sutil px-3.5 py-3 text-sm leading-relaxed">
              <span className="font-medium">O que o cliente quer:</span> {o.escopoResumido}
            </p>
          )}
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
          <p className="mt-4 text-xs text-texto-suave">
            {o.complexidade && <>Complexidade {ROTULO_COMPLEXIDADE[o.complexidade].toLowerCase()} · </>}
            Analisado {o.analisadoEm ? formatarQuando(o.analisadoEm, agora) : ""}
            {o.modeloIa ? (
              <>
                {" "}
                por <span className="font-mono text-texto">{o.modeloIa}</span>
              </>
            ) : (
              " (modelo não registrado)"
            )}
          </p>
        </Secao>
      ) : (
        <Aviso>Este projeto ainda aguarda a análise da IA. Ele entra primeiro na próxima varredura.</Aviso>
      )}

      {analisada && (
        <Secao id="acoes" titulo="O que você fez com ela" descricao="Toque de novo para desfazer.">
          <AcoesStatus id={o.id} statusAtual={o.status} />
          <div className="mt-2 border-t border-borda pt-4">
            <p className="mb-2 text-sm font-medium">A IA acertou?</p>
            <AcoesFeedback id={o.id} atual={o.feedback} />
          </div>
        </Secao>
      )}

      {analisada && o.veredito !== "nao_encaixa" && (
        <Secao
          id="proposta"
          titulo="Rascunho de proposta"
          descricao="Escrito a partir do pedido do cliente. Revise, copie e envie você mesma na plataforma."
        >
          <GeradorProposta oportunidadeId={o.id} ultimoRascunho={o.propostas[0]?.texto ?? null} />
        </Secao>
      )}

      {caso && (
        <Secao id="case" titulo="Case do portfólio para citar" descricao="Sugestão da IA; não altera a nota.">
          <p className="font-medium">{caso.nome}</p>
          <p className="mt-0.5 text-sm text-texto-suave">
            {caso.tipo} · {caso.nicho}
          </p>
          <ul className="mt-3 flex flex-wrap gap-1.5">
            {caso.destaques.map((destaque) => (
              <li key={destaque}>
                <Etiqueta className="bg-superficie-sutil text-texto-suave">{destaque}</Etiqueta>
              </li>
            ))}
          </ul>
          <a
            href={caso.url}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-3 inline-flex h-11 items-center gap-1.5 rounded-xl px-3 text-sm font-medium text-destaque transition-colors hover:bg-destaque-sutil"
          >
            Ver o case <IconeExterno tamanho="size-4" />
            <span className="sr-only">(abre em nova aba)</span>
          </a>
        </Secao>
      )}

      <Secao id="dados" titulo="Concorrência, orçamento e cliente">
        <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          <Dado rotulo="Propostas">{o.numPropostas ?? "—"}</Dado>
          <Dado rotulo="Interessados">{o.numInteressados ?? "—"}</Dado>
          <Dado rotulo="Orçamento">{formatarOrcamento(o.orcamento)}</Dado>
          <Dado rotulo="Nota do cliente">
            {o.cliente.avaliacao !== undefined ? `${o.cliente.avaliacao.toFixed(1).replace(".", ",")} de 5` : "Sem avaliações"}
          </Dado>
          <Dado rotulo="Avaliações do cliente">{o.cliente.numAvaliacoes ?? "—"}</Dado>
          <Dado rotulo="Publicado">{o.publicadoEm ? formatarQuando(o.publicadoEm, agora) : "—"}</Dado>
        </dl>
        {o.categoria && <p className="mt-3 text-xs text-texto-suave">Categoria: {o.categoria}</p>}
      </Secao>

      <Secao id="descricao" titulo="Descrição completa">
        <p className="whitespace-pre-line text-sm leading-relaxed [overflow-wrap:anywhere]">{o.descricao || "Sem descrição."}</p>
      </Secao>
    </div>
  );
}
