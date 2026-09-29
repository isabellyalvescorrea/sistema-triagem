import type { RepositorioVarredura, ResumoVarredura } from './pipeline';

/**
 * Execução no GitHub Actions (CLAUDE.md, seção 13). O consumo de minutos que a tela Fontes estima
 * vem de `varreduras.duracao_seg`; para contar também o checkout e o `npm ci`, o workflow grava o
 * início do job em `RADAR_INICIO_JOB` (segundos Unix) e a duração passa a valer desde ali.
 */

/** Um job que começou há mais de 6 h (limite do Actions) não é desta execução: ignora. */
const LIMITE_JOB_SEG = 6 * 60 * 60;

export function lerInicioJob(env: NodeJS.ProcessEnv, agora: Date): Date | undefined {
  const valor = Number(env.RADAR_INICIO_JOB);
  if (!Number.isInteger(valor) || valor <= 0) return undefined;
  const inicio = new Date(valor * 1000);
  const diferencaSeg = (agora.getTime() - inicio.getTime()) / 1000;
  return diferencaSeg >= 0 && diferencaSeg <= LIMITE_JOB_SEG ? inicio : undefined;
}

export function duracaoDesdeJob(resumo: ResumoVarredura, fim: Date, inicioJob: Date): ResumoVarredura {
  const desdeJob = Math.ceil((fim.getTime() - inicioJob.getTime()) / 1000);
  return { ...resumo, duracaoSeg: Math.max(resumo.duracaoSeg, desdeJob) };
}

/** Mesmo repositório, mas a duração gravada ao fechar a varredura conta o job inteiro. */
export function comDuracaoDoJob(repositorio: RepositorioVarredura, inicioJob: Date | undefined): RepositorioVarredura {
  if (!inicioJob) return repositorio;
  return {
    ...repositorio,
    finalizarVarredura: (id, resumo, fim) => repositorio.finalizarVarredura(id, duracaoDesdeJob(resumo, fim, inicioJob), fim),
  };
}
