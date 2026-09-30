import type { Metadata } from "next";
import { BotaoAcao } from "@/components/botao-acao";
import { Etiqueta } from "@/components/cartao-oportunidade";
import { Aviso, CabecalhoPagina, EstadoVazio, Secao } from "@/components/estrutura";
import { IconePulso } from "@/components/icones";
import { fontesRegistradas } from "@/components/rotulos";
import { carregarConfiguracoes } from "@/core/db/configuracoes";
import { duracoesDoMes, saudeFontes, ultimasVarreduras, type Varredura } from "@/core/db/painel";
import { lerUsoIA } from "@/core/db/uso-ia";
import { COTA_MENSAL_ACTIONS_MIN, LIMITE_ALERTA_ACTIONS, formatarQuando, minutosActions } from "@/core/formato";
import { bancoDoPainel } from "@/servidor/banco";
import { alternarFonte } from "../acoes";

export const metadata: Metadata = { title: "Fontes e uso" };

const STATUS_VARREDURA: Record<Varredura["status"], { texto: string; cor: string }> = {
  em_andamento: { texto: "Em andamento", cor: "bg-destaque-sutil text-destaque" },
  concluida: { texto: "Concluída", cor: "bg-nota-alta-fundo text-nota-alta" },
  falhou: { texto: "Com erro", cor: "bg-nota-baixa-fundo text-nota-baixa" },
  fora_da_janela: { texto: "Fora da janela", cor: "bg-superficie-sutil text-texto-suave" },
};

function Medidor({ rotulo, valor, maximo, detalhe }: { rotulo: string; valor: number; maximo: number; detalhe: string }) {
  const proporcao = maximo > 0 ? Math.min(1, valor / maximo) : 0;
  const cor = proporcao >= 0.8 ? "bg-nota-baixa" : proporcao >= 0.6 ? "bg-nota-media" : "bg-nota-alta";
  return (
    <div className="rounded-2xl border border-borda bg-superficie p-4 shadow-cartao">
      <div className="flex items-baseline justify-between gap-2">
        <p className="text-sm font-medium">{rotulo}</p>
        <p className="text-sm tabular-nums text-texto-suave">
          <span className="text-lg font-semibold text-texto">{valor}</span> / {maximo}
        </p>
      </div>
      <div
        role="progressbar"
        aria-label={rotulo}
        aria-valuemin={0}
        aria-valuemax={maximo}
        aria-valuenow={valor}
        className="mt-3 h-2 overflow-hidden rounded-full bg-superficie-sutil"
      >
        <div className={`h-full rounded-full ${cor}`} style={{ width: `${Math.round(proporcao * 100)}%` }} />
      </div>
      <p className="mt-2 text-xs text-texto-suave">{detalhe}</p>
    </div>
  );
}

function duracao(segundos: number | null): string {
  if (segundos === null) return "—";
  if (segundos < 60) return `${segundos}s`;
  return `${Math.floor(segundos / 60)}min ${segundos % 60}s`;
}

export default async function PaginaFontes() {
  const banco = bancoDoPainel();
  if (!banco.ok) return <Aviso tipo="atencao">O banco não está configurado: defina {banco.faltando.join(" e ")}.</Aviso>;

  const agora = new Date();
  const [saude, varreduras, usoHoje, duracoes, config] = await Promise.all([
    saudeFontes(banco.db),
    ultimasVarreduras(banco.db, 15),
    lerUsoIA(banco.db, agora),
    duracoesDoMes(banco.db, agora),
    carregarConfiguracoes(banco.db),
  ]);
  const saudePorFonte = new Map(saude.map((item) => [item.fonte, item]));
  const minutosMes = minutosActions(duracoes);

  return (
    <div className="space-y-6">
      <CabecalhoPagina titulo="Fontes e uso" descricao="Saúde das plataformas, histórico de varreduras e consumo das cotas gratuitas." />

      <div className="grid gap-3 sm:grid-cols-2">
        <Medidor
          rotulo="IA hoje"
          valor={usoHoje}
          maximo={config.limiteDiarioIA}
          detalhe="Requisições ao Gemini (análises e propostas). Zera à meia-noite de São Paulo."
        />
        <Medidor
          rotulo="GitHub Actions no mês"
          valor={minutosMes}
          maximo={COTA_MENSAL_ACTIONS_MIN}
          detalhe={`Estimativa: ${duracoes.length} execuções, cada uma arredondada para cima em minutos. Você recebe um aviso no celular ao passar de ${Math.round(COTA_MENSAL_ACTIONS_MIN * LIMITE_ALERTA_ACTIONS)} minutos.`}
        />
      </div>

      <Secao id="plataformas" titulo="Plataformas">
        <ul className="divide-y divide-borda">
          {fontesRegistradas().map((fonte) => {
            const estado = saudePorFonte.get(fonte.id);
            const ativa = estado?.ativa ?? true;
            const falhas = estado?.falhas_consecutivas ?? 0;
            const situacao = !ativa
              ? { texto: "Pausada", cor: "bg-superficie-sutil text-texto-suave" }
              : falhas >= 3
                ? { texto: "Parou de responder", cor: "bg-nota-baixa-fundo text-nota-baixa" }
                : falhas > 0
                  ? { texto: "Instável", cor: "bg-nota-media-fundo text-nota-media" }
                  : estado?.ultimo_sucesso
                    ? { texto: "Funcionando", cor: "bg-nota-alta-fundo text-nota-alta" }
                    : { texto: "Ainda não varrida", cor: "bg-superficie-sutil text-texto-suave" };
            return (
              <li key={fonte.id} className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-medium">{fonte.nome}</p>
                    <Etiqueta className={situacao.cor}>{situacao.texto}</Etiqueta>
                  </div>
                  <p className="mt-1 text-sm text-texto-suave">
                    Último sucesso: {estado?.ultimo_sucesso ? formatarQuando(estado.ultimo_sucesso, agora) : "nunca"}
                    {falhas > 0 && ` · ${falhas} ${falhas === 1 ? "falha seguida" : "falhas seguidas"}`}
                  </p>
                  {estado?.ultimo_erro && falhas > 0 && (
                    <p className="mt-1 break-words font-mono text-xs text-nota-baixa">{estado.ultimo_erro}</p>
                  )}
                </div>
                <BotaoAcao
                  acao={alternarFonte.bind(null, fonte.id, !ativa)}
                  rotulo={ativa ? "Pausar" : "Reativar"}
                  variante={ativa ? "perigo" : "secundario"}
                />
              </li>
            );
          })}
        </ul>
      </Secao>

      <Secao id="historico" titulo="Últimas varreduras">
        {varreduras.length === 0 ? (
          <EstadoVazio icone={<IconePulso />} titulo="Nenhuma varredura ainda" descricao="O histórico aparece aqui depois da primeira execução." />
        ) : (
          <ul className="divide-y divide-borda">
            {varreduras.map((varredura) => (
              <li key={varredura.id} className="py-3 first:pt-0 last:pb-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-sm font-medium">{formatarQuando(varredura.inicio, agora)}</p>
                  <Etiqueta className={STATUS_VARREDURA[varredura.status].cor}>{STATUS_VARREDURA[varredura.status].texto}</Etiqueta>
                  <span className="text-xs text-texto-suave">{varredura.origem === "manual" ? "manual" : "agendada"}</span>
                </div>
                {varredura.status !== "fora_da_janela" && (
                  <p className="mt-1 text-xs tabular-nums text-texto-suave">
                    {varredura.coletadas} coletadas · {varredura.novas} novas · {varredura.analisadas} analisadas ·{" "}
                    {varredura.requisicoes_ia} req. IA · {duracao(varredura.duracao_seg)}
                  </p>
                )}
                {varredura.erro && <p className="mt-1 break-words font-mono text-xs text-nota-baixa">{varredura.erro}</p>}
              </li>
            ))}
          </ul>
        )}
      </Secao>
    </div>
  );
}
