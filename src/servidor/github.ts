import { z } from "zod";

/**
 * Disparo manual da varredura (CLAUDE.md, seção 13): chama o workflow_dispatch do GitHub Actions
 * com o GH_TOKEN (fine-grained, só Actions deste repositório). Só roda no servidor.
 */

export const ARQUIVO_WORKFLOW = "varredura.yml";

export type ResultadoDisparo =
  | { ok: true }
  | { ok: false; motivo: "nao_configurado" | "workflow_ausente" | "sem_permissao" | "erro"; mensagem: string };

const repoSchema = z.string().regex(/^[\w.-]+\/[\w.-]+$/);

export async function dispararVarreduraManual(
  env: NodeJS.ProcessEnv = process.env,
  fetchHttp: typeof fetch = fetch,
): Promise<ResultadoDisparo> {
  const token = env.GH_TOKEN?.trim();
  const repo = env.GH_REPO?.trim();
  if (!token || !repo || !repoSchema.safeParse(repo).success) {
    return {
      ok: false,
      motivo: "nao_configurado",
      mensagem: "O disparo manual não está configurado: defina GH_TOKEN e GH_REPO na Vercel.",
    };
  }

  const resposta = await fetchHttp(
    `https://api.github.com/repos/${repo}/actions/workflows/${ARQUIVO_WORKFLOW}/dispatches`,
    {
      method: "POST",
      headers: {
        Accept: "application/vnd.github+json",
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
        "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent": "radar-de-freelas",
      },
      body: JSON.stringify({ ref: "main", inputs: { origem: "manual" } }),
      signal: AbortSignal.timeout(15_000),
    },
  );

  if (resposta.status === 204) return { ok: true };
  if (resposta.status === 404) {
    return { ok: false, motivo: "workflow_ausente", mensagem:
        "O GitHub respondeu 404: o GH_TOKEN não enxerga este repositório (em Repository access, escolha só o sistema-triagem) ou o workflow não está no main.",
    };
  }
  if (resposta.status === 401 || resposta.status === 403) {
    return { ok: false, motivo: "sem_permissao", mensagem: "O GH_TOKEN expirou ou não tem permissão de Actions (leitura e escrita) neste repositório." };
  }
  return { ok: false, motivo: "erro", mensagem: `O GitHub respondeu HTTP ${resposta.status}.` };
}
