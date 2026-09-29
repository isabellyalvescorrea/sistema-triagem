import type { Metadata } from "next";
import Link from "next/link";
import { BotaoVarredura, type EstadoBotaoJson } from "@/components/botao-varredura";
import { CartaoOportunidade } from "@/components/cartao-oportunidade";
import { ConviteNotificacoes } from "@/components/convite-notificacoes";
import { Aviso, CabecalhoPagina, EstadoVazio } from "@/components/estrutura";
import { IconeEstrela, IconeLista, IconeRelogio, IconeAtualizar } from "@/components/icones";
import { carregarConfiguracoes } from "@/core/db/configuracoes";
import { resumoPainel } from "@/core/db/painel";
import { formatarQuando, proximaVarredura, tempoAte, tempoDesde } from "@/core/formato";
import { estadoBotaoVarredura } from "@/core/varredura-manual";
import { bancoDoPainel } from "@/servidor/banco";

export const metadata: Metadata = { title: "Painel" };

const ROTULO_STATUS_VARREDURA = {
  em_andamento: "em andamento",
  concluida: "concluída",
  falhou: "com erro",
  fora_da_janela: "fora da janela",
} as const;

const dataLonga = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Sao_Paulo",
  weekday: "long",
  day: "numeric",
  month: "long",
});

function Indicador({
  rotulo,
  valor,
  detalhe,
  icone,
}: {
  rotulo: string;
  valor: React.ReactNode;
  detalhe?: React.ReactNode;
  icone: React.ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-borda bg-superficie p-4 shadow-cartao">
      <div className="flex items-center gap-2 text-xs font-medium text-texto-suave">
        {icone}
        {rotulo}
      </div>
      <p className="mt-2 text-2xl font-semibold tracking-tight tabular-nums">{valor}</p>
      {detalhe && <p className="mt-0.5 truncate text-xs text-texto-suave">{detalhe}</p>}
    </div>
  );
}

export default async function PaginaPainel() {
  const banco = bancoDoPainel();
  const agora = new Date();
  const hoje = dataLonga.format(agora);

  if (!banco.ok) {
    return (
      <div className="space-y-6">
        <CabecalhoPagina titulo="Painel" descricao={hoje} />
        <Aviso tipo="atencao">O banco não está configurado: defina {banco.faltando.join(" e ")}.</Aviso>
      </div>
    );
  }

  const [resumo, config] = await Promise.all([resumoPainel(banco.db, agora), carregarConfiguracoes(banco.db)]);
  const ultima = resumo.ultimaVarredura;
  const proxima = proximaVarredura(agora, config);
  const botao = estadoBotaoVarredura(ultima, config.cooldownManualMin, agora);
  const botaoJson: EstadoBotaoJson =
    botao.estado === "em_andamento"
      ? { estado: "em_andamento", desde: botao.desde.toISOString() }
      : botao.estado === "espera"
        ? { estado: "espera", disponivelEm: botao.disponivelEm.toISOString() }
        : { estado: "disponivel" };

  return (
    <div className="space-y-6">
      <CabecalhoPagina
        titulo="Painel"
        descricao={hoje.charAt(0).toUpperCase() + hoje.slice(1)}
        acoes={<BotaoVarredura inicial={botaoJson} />}
      />

      <ConviteNotificacoes />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Indicador
          rotulo="Novas hoje"
          icone={<IconeLista tamanho="size-4" />}
          valor={resumo.novasHoje}
          detalhe="encaixam ou talvez"
        />
        <Indicador
          rotulo="Melhor nota hoje"
          icone={<IconeEstrela tamanho="size-4" />}
          valor={resumo.melhorNotaHoje ?? "—"}
          detalhe={resumo.melhorNotaHoje === null ? "nenhuma ainda" : `mínimo para avisar: ${config.notaMinimaNotificacao}`}
        />
        <Indicador
          rotulo="Última varredura"
          icone={<IconeAtualizar tamanho="size-4" />}
          valor={ultima ? tempoDesde(ultima.inicio, agora) : "—"}
          detalhe={ultima ? `${formatarQuando(ultima.inicio, agora)}, ${ROTULO_STATUS_VARREDURA[ultima.status]}` : "nenhuma ainda"}
        />
        <Indicador
          rotulo="Próxima agendada"
          icone={<IconeRelogio tamanho="size-4" />}
          valor={proxima ? tempoAte(proxima, agora) : "—"}
          detalhe={proxima ? formatarQuando(proxima, agora) : "sem dias ativos"}
        />
      </div>

      {resumo.pendentes > 0 && (
        <Aviso>
          {resumo.pendentes === 1 ? "1 projeto aguarda" : `${resumo.pendentes} projetos aguardam`} análise da IA. Eles entram
          primeiro na próxima varredura.
        </Aviso>
      )}

      <section aria-labelledby="melhores-titulo" className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h2 id="melhores-titulo" className="text-base font-semibold">
            Melhores oportunidades abertas
          </h2>
          <Link
            href="/oportunidades"
            className="inline-flex h-11 shrink-0 items-center whitespace-nowrap rounded-xl px-3 text-sm font-medium text-destaque transition-colors hover:bg-destaque-sutil"
          >
            Ver todas
          </Link>
        </div>

        {resumo.melhores.length === 0 ? (
          <EstadoVazio
            icone={<IconeLista />}
            titulo="Nenhuma oportunidade aberta agora"
            descricao="Quando a IA encontrar projetos que encaixam no seu perfil, eles aparecem aqui, dos melhores para os piores."
          />
        ) : (
          <ul className="space-y-3">
            {resumo.melhores.map((oportunidade) => (
              <li key={oportunidade.id}>
                <CartaoOportunidade oportunidade={oportunidade} agora={agora} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
