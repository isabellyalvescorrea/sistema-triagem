import type { Metadata } from "next";
import { cookies } from "next/headers";
import { BotaoAcao } from "@/components/botao-acao";
import { Etiqueta } from "@/components/cartao-oportunidade";
import { Aviso, CabecalhoPagina, Secao } from "@/components/estrutura";
import { IconeExterno, IconeMais } from "@/components/icones";
import { carregarConfiguracoes } from "@/core/db/configuracoes";
import { listarPortfolio } from "@/core/db/portfolio";
import { contarInscricoes } from "@/core/db/push";
import { lerAmbientePush } from "@/core/push/envio";
import { bancoDoPainel } from "@/servidor/banco";
import { alternarCase } from "../acoes";
import { COOKIE_TEMA, lerTema } from "@/tema";
import { FormularioAjustes, FormularioCase } from "./formularios";
import { PainelNotificacoes } from "./notificacoes";
import { SeletorTema } from "./seletor-tema";

export const metadata: Metadata = { title: "Configurações" };

const ROTULO_COMPLEXIDADE_CASE = { simples: "Simples", media: "Média", media_alta: "Média-alta", alta: "Alta" } as const;

const classeResumo =
  "flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-xl px-3 text-sm font-medium text-destaque transition-colors hover:bg-destaque-sutil [&::-webkit-details-marker]:hidden";

export default async function PaginaConfiguracoes() {
  const banco = bancoDoPainel();
  if (!banco.ok) return <Aviso tipo="atencao">O banco não está configurado: defina {banco.faltando.join(" e ")}.</Aviso>;

  const [config, portfolio, armazenamento, aparelhos] = await Promise.all([
    carregarConfiguracoes(banco.db),
    listarPortfolio(banco.db),
    cookies(),
    contarInscricoes(banco.db),
  ]);
  const push = lerAmbientePush();
  const tema = lerTema(armazenamento.get(COOKIE_TEMA)?.value);

  return (
    <div className="space-y-6">
      <CabecalhoPagina titulo="Configurações" descricao="Aparência, regras da varredura e da triagem, portfólio e notificações." />

      <Secao id="aparencia" titulo="Aparência" descricao="Fica salvo neste aparelho.">
        <SeletorTema atual={tema} />
      </Secao>

      <Secao id="regras" titulo="Varredura e triagem" descricao="Valem a partir da próxima varredura.">
        <FormularioAjustes config={config} />
      </Secao>

      <Secao
        id="portfolio"
        titulo="Portfólio"
        descricao="A IA sugere o case mais parecido com cada pedido e o rascunho de proposta o cita. Não altera a nota."
      >
        <ul className="divide-y divide-borda">
          {portfolio.map((caso) => (
            <li key={caso.slug} className="py-4 first:pt-0">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-medium">{caso.nome}</p>
                    {!caso.ativo && <Etiqueta className="bg-superficie-sutil text-texto-suave">Desativado</Etiqueta>}
                  </div>
                  <p className="mt-0.5 text-sm text-texto-suave">
                    {caso.tipo} · {caso.nicho} · {ROTULO_COMPLEXIDADE_CASE[caso.complexidade]}
                  </p>
                  <a
                    href={caso.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-1 inline-flex min-h-11 items-center gap-1 break-all text-sm text-destaque hover:underline"
                  >
                    {caso.url.replace(/^https:\/\//, "").replace(/\/$/, "")}
                    <IconeExterno tamanho="size-3.5" />
                    <span className="sr-only">(abre em nova aba)</span>
                  </a>
                </div>
                <BotaoAcao
                  acao={alternarCase.bind(null, caso.slug, !caso.ativo)}
                  rotulo={caso.ativo ? "Desativar" : "Reativar"}
                  variante={caso.ativo ? "perigo" : "secundario"}
                />
              </div>
              <details className="group mt-1">
                <summary className={classeResumo}>
                  <span className="group-open:hidden">Editar</span>
                  <span className="hidden group-open:inline">Fechar edição</span>
                </summary>
                <div className="mt-3 rounded-xl border border-borda p-4">
                  <FormularioCase caso={caso} />
                </div>
              </details>
            </li>
          ))}
        </ul>
        <details className="group mt-4 border-t border-borda pt-4">
          <summary className={classeResumo}>
            <IconeMais tamanho="size-4" />
            Adicionar case
          </summary>
          <div className="mt-3 rounded-xl border border-borda p-4">
            <FormularioCase caso={null} />
          </div>
        </details>
      </Secao>

      <Secao
        id="notificacoes"
        titulo="Notificações no celular"
        descricao={`Chegam as oportunidades que encaixam com nota ${config.notaMinimaNotificacao} ou mais. Mais de 3 de uma vez viram um aviso só.`}
      >
        <PainelNotificacoes chavePublica={push.configurado ? push.vapid.publica : null} aparelhos={aparelhos} />
      </Secao>
    </div>
  );
}
