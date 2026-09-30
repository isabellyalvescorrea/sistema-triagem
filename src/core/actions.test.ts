import { describe, expect, it } from 'vitest';
import { comDuracaoDoJob, duracaoDesdeJob, lerInicioJob } from './actions';
import { resumoForaDaJanela, type RepositorioVarredura, type ResumoVarredura } from './pipeline';

const AGORA = new Date('2026-09-29T14:03:00Z');
const env = (valor?: string) => ({ NODE_ENV: 'test', RADAR_INICIO_JOB: valor }) as NodeJS.ProcessEnv;
const segundos = (data: Date) => String(Math.floor(data.getTime() / 1000));

describe('início do job do Actions', () => {
  it('lê o instante gravado pelo workflow', () => {
    const inicio = new Date('2026-09-29T14:01:30Z');
    expect(lerInicioJob(env(segundos(inicio)), AGORA)).toEqual(inicio);
  });

  it('ignora ausente, inválido, no futuro ou velho demais', () => {
    expect(lerInicioJob(env(), AGORA)).toBeUndefined();
    expect(lerInicioJob(env('abc'), AGORA)).toBeUndefined();
    expect(lerInicioJob(env(segundos(new Date(AGORA.getTime() + 60_000))), AGORA)).toBeUndefined();
    expect(lerInicioJob(env(segundos(new Date(AGORA.getTime() - 7 * 3_600_000))), AGORA)).toBeUndefined();
  });
});

describe('duração contada desde o início do job', () => {
  const resumo: ResumoVarredura = { ...resumoForaDaJanela(), status: 'concluida', duracaoSeg: 95 };

  it('soma o checkout e o npm ci à duração do script', () => {
    const inicioJob = new Date(AGORA.getTime() - 150_500);
    expect(duracaoDesdeJob(resumo, AGORA, inicioJob).duracaoSeg).toBe(151);
  });

  it('nunca reduz a duração medida pelo próprio script', () => {
    expect(duracaoDesdeJob(resumo, AGORA, new Date(AGORA.getTime() - 10_000)).duracaoSeg).toBe(95);
  });

  it('o repositório envolvido grava a duração do job; sem início do job, fica igual', async () => {
    const gravados: ResumoVarredura[] = [];
    const base = { finalizarVarredura: async (_id: string, r: ResumoVarredura) => void gravados.push(r) } as unknown as RepositorioVarredura;
    await comDuracaoDoJob(base, new Date(AGORA.getTime() - 200_000)).finalizarVarredura('v1', resumo, AGORA);
    expect(gravados[0].duracaoSeg).toBe(200);
    expect(comDuracaoDoJob(base, undefined)).toBe(base);
  });
});
