/**
 * Ponto de entrada do worker (GitHub Actions ou local).
 *
 *   npm run varredura -- --origem=manual        # varredura real (grava no banco)
 *   npm run varredura -- --origem=manual --simular   # coleta de verdade, mas não grava nada
 *   npm run varredura -- --origem=manual --so-analise  # não coleta: só analisa os pendentes com a IA
 *
 * Execuções agendadas fora da janela configurada (dias e horário de São Paulo) encerram sem coletar.
 */
import { comDuracaoDoJob, lerInicioJob } from "../src/core/actions";
import { criarClienteHttp } from "../src/core/coleta/http";
import { obterClienteBanco } from "../src/core/db/cliente";
import { carregarConfiguracoes } from "../src/core/db/configuracoes";
import { criarRepositorioVarredura } from "../src/core/db/varredura";
import { ATRASO_TOLERADO_CRON_MIN, estaNaJanela } from "../src/core/horario";
import { criarModeloGemini, lerAmbienteIA } from "../src/core/ia/modelo";
import { registradorConsole } from "../src/core/log";
import { criarRepositorioInscricoes } from "../src/core/db/push";
import { criarNotificador, lerAmbientePush } from "../src/core/push/envio";
import {
  executarVarredura,
  resumoForaDaJanela,
  verificarCotaActions,
  type NotificacaoVarredura,
  type OrigemVarredura,
  type RepositorioVarredura,
} from "../src/core/pipeline";
import type { OportunidadeBruta } from "../src/core/tipos";
import { modalidades } from "../src/modalidades";

function lerArgumentos(argv: string[]) {
  const valor = (nome: string) => argv.find((arg) => arg.startsWith(`--${nome}=`))?.split("=")[1];
  const origemTexto = valor("origem") ?? process.env.ORIGEM ?? "agendada";
  if (origemTexto !== "agendada" && origemTexto !== "manual") {
    throw new Error(`Origem inválida: "${origemTexto}". Use agendada ou manual.`);
  }
  const simular = argv.includes("--simular");
  const soAnalise = argv.includes("--so-analise");
  if (simular && soAnalise) throw new Error("Use --simular ou --so-analise, não os dois.");
  return { origem: origemTexto as OrigemVarredura, simular, soAnalise };
}

/** Lê o banco de verdade (deduplicação real), mas não grava nada nem usa a IA: mostra o que seria salvo. */
function repositorioSimulado(real: RepositorioVarredura): RepositorioVarredura {
  return {
    iniciarVarredura: async () => "simulacao",
    finalizarVarredura: async () => {},
    fontesInativas: () => real.fontesInativas(),
    registrarSaudeFonte: async () => 0,
    idsExistentes: (fonte, ids) => real.idsExistentes(fonte, ids),
    salvarPendentes: async (_modalidade, oportunidades: OportunidadeBruta[]) => {
      for (const oportunidade of oportunidades) {
        const quando = oportunidade.publicadoEm?.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" }) ?? "?";
        console.log(
          `   • [${oportunidade.idExterno}] ${oportunidade.titulo} — ${oportunidade.categoria ?? "sem categoria"} · ` +
            `${oportunidade.numPropostas ?? "?"} propostas · ${oportunidade.numInteressados ?? "?"} interessados · ` +
            `orçamento: ${oportunidade.orcamentoTexto ?? "?"} · publicado ${quando}`,
        );
      }
      return oportunidades.length;
    },
    listarPendentes: async () => [],
    salvarAnalises: async () => 0,
    usoIAHoje: (agora) => real.usoIAHoje(agora),
    registrarUsoIA: async () => 0,
    contextoTriagem: (modalidade) => real.contextoTriagem(modalidade),
    listarNotificaveis: async () => [],
    marcarNotificadas: async () => {},
    duracoesDoMes: async () => [],
  };
}

/** Web Push para a varredura e os alertas de saúde. Sem chaves VAPID (ou em simulação), não notifica. */
function montarNotificacao(db: ReturnType<typeof obterClienteBanco>, simular: boolean): NotificacaoVarredura | undefined {
  const ambientePush = lerAmbientePush();
  if (simular) return undefined;
  if (!ambientePush.configurado) {
    console.warn(`⚠ Web Push não configurado (${ambientePush.faltando.join(", ")}): a varredura não notifica.`);
    return undefined;
  }
  return {
    notificador: criarNotificador({
      repositorio: criarRepositorioInscricoes(db),
      log: registradorConsole,
      vapid: ambientePush.vapid,
    }),
    nomeFonte: (id: string) => nomesFontes.get(id) ?? id,
  };
}

const nomesFontes = new Map(modalidades.flatMap((modalidade) => modalidade.fontes.map((fonte) => [fonte.id, fonte.nome])));

async function main() {
  const { origem, simular, soAnalise } = lerArgumentos(process.argv.slice(2));
  const db = obterClienteBanco();
  const config = await carregarConfiguracoes(db);
  const agora = new Date();
  // No Actions, a duração gravada conta o job inteiro (checkout e npm ci), como o GitHub cobra.
  const repositorioReal = comDuracaoDoJob(criarRepositorioVarredura(db), lerInicioJob(process.env, agora));

  if (origem === "agendada" && !estaNaJanela(agora, config, ATRASO_TOLERADO_CRON_MIN)) {
    console.log("Fora da janela configurada (dias e horário de São Paulo). Nada a fazer.");
    if (!simular) {
      const id = await repositorioReal.iniciarVarredura(origem, agora);
      await repositorioReal.finalizarVarredura(id, resumoForaDaJanela(), agora);
      // Mesmo sem coletar, a execução gastou minutos do Actions.
      await verificarCotaActions({
        repositorio: repositorioReal,
        notificacao: montarNotificacao(db, simular),
        idVarredura: id,
        agora: new Date(),
        log: registradorConsole,
      });
    }
    return;
  }

  if (simular) console.log("Modo simulação: coleta real, nada é gravado no banco.\n");
  if (soAnalise) console.log("Modo só análise: nenhuma página é aberta; só os pendentes vão para a IA.\n");

  const repositorio = simular ? repositorioSimulado(repositorioReal) : repositorioReal;
  const http = criarClienteHttp();
  const ambienteIA = lerAmbienteIA();
  const modelo = ambienteIA.configurado && !simular ? criarModeloGemini() : undefined;
  if (!ambienteIA.configurado) {
    console.warn(`⚠ IA não configurada (${ambienteIA.faltando.join(", ")}): só coleta; a análise fica para depois.`);
  }
  const notificacao = montarNotificacao(db, simular);
  let falhou = false;

  for (const modalidade of modalidades) {
    const { resumo } = await executarVarredura({
      origem,
      modalidade: modalidade.id,
      fontes: soAnalise ? [] : modalidade.fontes,
      config,
      repositorio,
      http,
      log: registradorConsole,
      triagem: modelo ? { modelo, perfil: modalidade.perfil } : undefined,
      notificacao,
    });
    falhou ||= resumo.status === "falhou";
  }

  process.exitCode = falhou ? 1 : 0;
}

main().catch((erro: unknown) => {
  console.error("✖ Varredura abortada:", erro instanceof Error ? erro.message : erro);
  process.exit(1);
});
