import type { Metadata } from "next";
import Link from "next/link";
import { z } from "zod";
import { CartaoOportunidade } from "@/components/cartao-oportunidade";
import { Aviso, CabecalhoPagina, EstadoVazio, Paginacao } from "@/components/estrutura";
import { IconeLista } from "@/components/icones";
import { fontesRegistradas } from "@/components/rotulos";
import { FILTROS_PADRAO, listarOportunidades, type FiltrosOportunidades } from "@/core/db/painel";
import { bancoDoPainel } from "@/servidor/banco";

export const metadata: Metadata = { title: "Oportunidades" };

const filtrosSchema = z.object({
  status: z.enum(["abertas", "todas", "nova", "vista", "proposta_enviada", "descartada"]).catch(FILTROS_PADRAO.status),
  veredito: z.enum(["todos", "encaixa", "talvez"]).catch(FILTROS_PADRAO.veredito),
  fonte: z.string().regex(/^[a-z0-9-]{1,40}$/).nullable().catch(null),
  ordem: z.enum(["nota", "recencia"]).catch(FILTROS_PADRAO.ordem),
  pagina: z.coerce.number().int().min(1).max(500).catch(1),
});

function lerFiltros(parametros: Record<string, string | string[] | undefined>): FiltrosOportunidades {
  const valor = (chave: string) => {
    const bruto = parametros[chave];
    return Array.isArray(bruto) ? bruto[0] : bruto;
  };
  return filtrosSchema.parse({
    status: valor("status"),
    veredito: valor("veredito"),
    fonte: valor("fonte") ?? null,
    ordem: valor("ordem"),
    pagina: valor("pagina"),
  });
}

function hrefCom(filtros: FiltrosOportunidades, mudanca: Partial<FiltrosOportunidades>): string {
  const final = { ...filtros, pagina: 1, ...mudanca };
  const busca = new URLSearchParams();
  if (final.status !== FILTROS_PADRAO.status) busca.set("status", final.status);
  if (final.veredito !== FILTROS_PADRAO.veredito) busca.set("veredito", final.veredito);
  if (final.fonte) busca.set("fonte", final.fonte);
  if (final.ordem !== FILTROS_PADRAO.ordem) busca.set("ordem", final.ordem);
  if (final.pagina > 1) busca.set("pagina", String(final.pagina));
  const texto = busca.toString();
  return texto ? `/oportunidades?${texto}` : "/oportunidades";
}

function GrupoFiltro<T extends string | null>({
  rotulo,
  opcoes,
  atual,
  href,
}: {
  rotulo: string;
  opcoes: { valor: T; texto: string }[];
  atual: T;
  href: (valor: T) => string;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-xs font-medium text-texto-suave">{rotulo}</span>
      <ul className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1 [scrollbar-width:none]" aria-label={rotulo}>
        {opcoes.map((opcao) => {
          const selecionado = opcao.valor === atual;
          return (
            <li key={opcao.valor ?? "todas"} className="shrink-0">
              <Link
                href={href(opcao.valor)}
                aria-current={selecionado ? "true" : undefined}
                className={`inline-flex h-11 items-center rounded-full border px-4 text-sm font-medium transition-colors ${
                  selecionado
                    ? "border-destaque bg-destaque text-destaque-contraste"
                    : "border-borda-controle bg-superficie text-texto-suave hover:border-texto-suave hover:text-texto"
                }`}
              >
                {opcao.texto}
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export default async function PaginaOportunidades({ searchParams }: PageProps<"/oportunidades">) {
  const filtros = lerFiltros(await searchParams);
  const banco = bancoDoPainel();
  if (!banco.ok) {
    return <Aviso tipo="atencao">O banco não está configurado: defina {banco.faltando.join(" e ")}.</Aviso>;
  }

  const agora = new Date();
  const resultado = await listarOportunidades(banco.db, filtros);
  const fontes = fontesRegistradas();
  const temFiltro =
    filtros.status !== FILTROS_PADRAO.status || filtros.veredito !== FILTROS_PADRAO.veredito || filtros.fonte !== null;

  return (
    <div className="space-y-5">
      <CabecalhoPagina
        titulo="Oportunidades"
        descricao={`${resultado.total} ${resultado.total === 1 ? "projeto" : "projetos"} que encaixam ou podem encaixar no seu perfil.`}
      />

      <div className="space-y-3 rounded-2xl border border-borda bg-superficie p-4 shadow-cartao">
        <GrupoFiltro
          rotulo="Status"
          atual={filtros.status}
          href={(valor) => hrefCom(filtros, { status: valor })}
          opcoes={[
            { valor: "abertas", texto: "Abertas" },
            { valor: "nova", texto: "Novas" },
            { valor: "vista", texto: "Vistas" },
            { valor: "proposta_enviada", texto: "Proposta enviada" },
            { valor: "descartada", texto: "Descartadas por mim" },
            { valor: "todas", texto: "Todas" },
          ]}
        />
        <div className="grid gap-3 sm:grid-cols-2">
          <GrupoFiltro
            rotulo="Veredito"
            atual={filtros.veredito}
            href={(valor) => hrefCom(filtros, { veredito: valor })}
            opcoes={[
              { valor: "todos", texto: "Todos" },
              { valor: "encaixa", texto: "Encaixa" },
              { valor: "talvez", texto: "Talvez" },
            ]}
          />
          <GrupoFiltro
            rotulo="Ordenar por"
            atual={filtros.ordem}
            href={(valor) => hrefCom(filtros, { ordem: valor })}
            opcoes={[
              { valor: "nota", texto: "Nota" },
              { valor: "recencia", texto: "Mais recentes" },
            ]}
          />
        </div>
        {fontes.length > 1 && (
          <GrupoFiltro
            rotulo="Fonte"
            atual={filtros.fonte}
            href={(valor) => hrefCom(filtros, { fonte: valor })}
            opcoes={[{ valor: null, texto: "Todas" }, ...fontes.map((fonte) => ({ valor: fonte.id, texto: fonte.nome }))]}
          />
        )}
      </div>

      {resultado.itens.length === 0 ? (
        <EstadoVazio
          icone={<IconeLista />}
          titulo={temFiltro ? "Nada com esses filtros" : "Nenhuma oportunidade ainda"}
          descricao={
            temFiltro
              ? "Tente outro status ou veredito."
              : "As varreduras rodam de hora em hora nos dias úteis. Os projetos que encaixam aparecem aqui."
          }
          acao={temFiltro ? { href: "/oportunidades", rotulo: "Limpar filtros" } : undefined}
        />
      ) : (
        <ul className="space-y-3">
          {resultado.itens.map((oportunidade) => (
            <li key={oportunidade.id}>
              <CartaoOportunidade oportunidade={oportunidade} agora={agora} />
            </li>
          ))}
        </ul>
      )}

      <Paginacao
        pagina={resultado.pagina}
        totalPaginas={resultado.totalPaginas}
        hrefDaPagina={(pagina) => hrefCom(filtros, { pagina })}
      />
    </div>
  );
}
