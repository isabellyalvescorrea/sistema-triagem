/**
 * npm run avaliar-ia
 *
 * Envia os 10 casos manuais (src/modalidades/freelancer/avaliacao.ts) ao Gemini real, num único lote,
 * e compara o veredito com o esperado. Conta 1 requisição (2 se precisar reenviar itens inválidos)
 * no contador diário do banco, quando o Supabase estiver configurado.
 */
import { lerAmbienteBanco, obterClienteBanco } from "../src/core/db/cliente";
import { carregarConfiguracoes } from "../src/core/db/configuracoes";
import { listarPortfolio } from "../src/core/db/portfolio";
import { lerUsoIA, registrarUsoIA } from "../src/core/db/uso-ia";
import { CONFIGURACOES_PADRAO } from "../src/core/config";
import { criarModeloGemini, lerAmbienteIA } from "../src/core/ia/modelo";
import { montarPromptSistema } from "../src/core/ia/prompt";
import { analisarPendentes, type ContadorUsoIA } from "../src/core/ia/triagem";
import { registradorConsole } from "../src/core/log";
import { casosAvaliacao } from "../src/modalidades/freelancer/avaliacao";
import { perfilFreelancer } from "../src/modalidades/freelancer/perfil";

async function main() {
  const ambienteIA = lerAmbienteIA();
  if (!ambienteIA.configurado) {
    console.error(`✖ Faltam no .env.local: ${ambienteIA.faltando.join(", ")}`);
    process.exit(1);
  }

  const bancoConfigurado = lerAmbienteBanco().configurado;
  const db = bancoConfigurado ? obterClienteBanco() : null;
  const config = db ? await carregarConfiguracoes(db) : CONFIGURACOES_PADRAO;
  const portfolio = db ? await listarPortfolio(db, { apenasAtivos: true }) : [];

  let usoLocal = 0;
  const contador: ContadorUsoIA = db
    ? { usoHoje: () => lerUsoIA(db), registrar: (quantidade) => registrarUsoIA(db, quantidade) }
    : { usoHoje: async () => usoLocal, registrar: async (quantidade) => (usoLocal += quantidade) };

  const agora = new Date();
  const casos = casosAvaliacao(agora);
  const modelo = criarModeloGemini();
  console.log(`Avaliando ${casos.length} casos com ${modelo.nome}…\n`);

  const resultado = await analisarPendentes({
    pendentes: casos.map((caso) => ({ id: caso.oportunidade.idExterno, oportunidade: caso.oportunidade })),
    modelo,
    contador,
    promptSistema: montarPromptSistema({ perfil: perfilFreelancer, config, portfolio, feedbacks: [] }),
    regras: { orcamentoReferencia: config.orcamentoReferencia, slugsPortfolio: new Set(portfolio.map((c) => c.slug)) },
    limiteDiario: config.limiteDiarioIA,
    tamanhoLote: casos.length,
    agora: () => agora,
    log: registradorConsole,
  });

  const porId = new Map(resultado.analises.map(({ id, analise }) => [id, analise]));
  let acertos = 0;

  for (const caso of casos) {
    const analise = porId.get(caso.oportunidade.idExterno);
    if (!analise) {
      console.log(`✖ ${caso.oportunidade.titulo}\n   sem análise (esperado: ${caso.esperado})\n`);
      continue;
    }
    const alertasFaltando = (caso.alertasEsperados ?? []).filter(
      (esperado) => !analise.alertas.some((alerta) => alerta.toLowerCase().includes(esperado.toLowerCase())),
    );
    const certo = analise.veredito === caso.esperado;
    if (certo) acertos += 1;

    console.log(`${certo ? "✔" : "✖"} ${caso.oportunidade.titulo}`);
    console.log(`   esperado: ${caso.esperado} | IA: ${analise.veredito} (nota ${analise.nota}, ${analise.complexidade})`);
    console.log(`   motivo: ${analise.motivo}`);
    console.log(`   escopo: ${analise.escopoResumido}`);
    console.log(`   alertas: ${analise.alertas.join("; ") || "nenhum"}${analise.casePortfolio ? ` | case: ${analise.casePortfolio}` : ""}`);
    if (alertasFaltando.length > 0) console.log(`   ⚠ alerta esperado ausente: ${alertasFaltando.join(", ")}`);
    console.log("");
  }

  console.log(`Resultado: ${acertos}/${casos.length} vereditos iguais ao esperado, em ${resultado.requisicoes} requisição(ões).`);
  if (resultado.parada) console.log(`⚠ ${resultado.parada.detalhe}`);
  process.exitCode = acertos >= 8 ? 0 : 1;
}

main().catch((erro: unknown) => {
  console.error("✖ Falha:", erro instanceof Error ? erro.message : erro);
  process.exit(1);
});
