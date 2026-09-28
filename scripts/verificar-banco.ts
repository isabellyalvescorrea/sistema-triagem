/**
 * npm run verificar-banco
 *
 * Confere, com as chaves do .env.local, se o Supabase está pronto: conexão, tabelas das migrations,
 * configurações iniciais, portfólio, contador de IA e a tabela de tentativas de acesso.
 * Não altera dados (o teste do contador soma zero ao dia de hoje). Nenhuma chave é impressa.
 */
import { lerAmbienteBanco, obterClienteBanco } from "../src/core/db/cliente";
import { carregarConfiguracoes } from "../src/core/db/configuracoes";
import { listarPortfolio } from "../src/core/db/portfolio";
import { registrarUsoIA } from "../src/core/db/uso-ia";

const TABELAS = [
  "oportunidades",
  "feedback",
  "propostas",
  "varreduras",
  "fontes_saude",
  "uso_ia",
  "push_inscricoes",
  "tentativas_acesso",
  "configuracoes",
  "portfolio",
];

let falhas = 0;

async function checar(descricao: string, verificacao: () => Promise<string | void>) {
  try {
    const detalhe = await verificacao();
    console.log(`✔ ${descricao}${detalhe ? ` — ${detalhe}` : ""}`);
  } catch (erro) {
    falhas += 1;
    console.log(`✖ ${descricao} — ${erro instanceof Error ? erro.message : String(erro)}`);
  }
}

async function main() {
  const ambiente = lerAmbienteBanco();
  if (!ambiente.configurado) {
    console.error(`✖ Faltam no .env.local: ${ambiente.faltando.join(", ")}`);
    process.exit(1);
  }
  console.log(`Verificando ${new URL(ambiente.url).host}…\n`);

  const db = obterClienteBanco();

  for (const tabela of TABELAS) {
    await checar(`tabela ${tabela}`, async () => {
      const { error } = await db.from(tabela).select("*", { head: true, count: "exact" });
      if (error) throw new Error(error.message);
    });
  }

  await checar("coluna tentativas_acesso.ultima_falha_em", async () => {
    const { error } = await db.from("tentativas_acesso").select("ultima_falha_em").limit(1);
    if (error) throw new Error(error.message);
  });

  await checar("coluna oportunidades.num_interessados (migration 20260929090000)", async () => {
    const { error } = await db.from("oportunidades").select("num_interessados").limit(1);
    if (error) throw new Error(error.message);
  });

  await checar("coluna oportunidades.modelo_ia (migration 20260929150000)", async () => {
    const { error } = await db.from("oportunidades").select("modelo_ia").limit(1);
    if (error) throw new Error(error.message);
  });

  await checar("configurações iniciais", async () => {
    const config = await carregarConfiguracoes(db);
    return `nota mínima ${config.notaMinimaNotificacao}, lote de ${config.tamanhoLote}, limite diário de IA ${config.limiteDiarioIA}`;
  });

  await checar("portfólio", async () => {
    const casos = await listarPortfolio(db);
    if (casos.length === 0) throw new Error("vazio: rode a migration de dados iniciais");
    return `${casos.length} cases (${casos.map((caso) => caso.slug).join(", ")})`;
  });

  await checar("função incrementar_uso_ia / contador de hoje", async () => {
    return `${await registrarUsoIA(db, 0)} requisições hoje`;
  });

  if (falhas === 0) {
    console.log("\n✔ Banco pronto.");
  } else {
    console.log(`\n✖ ${falhas} verificação(ões) falharam.`);
    console.log("  Se todas falharam: confira SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY (use a chave secreta, não a publicável).");
    console.log("  Se só algumas: rode as migrations de supabase/migrations em ordem (veja o README).");
  }
  process.exit(falhas === 0 ? 0 : 1);
}

main().catch((erro: unknown) => {
  console.error("✖ Falha inesperada:", erro instanceof Error ? erro.message : erro);
  process.exit(1);
});
