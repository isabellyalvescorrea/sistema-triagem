import { describe, expect, it } from "vitest";
import {
  BLOQUEIO_MS,
  MAX_TENTATIVAS,
  criarRepositorioTentativasEmMemoria,
  hashIp,
  ipDaRequisicao,
  registrarFalha,
  situacaoAcesso,
  type EstadoTentativas,
} from "./tentativas";

const inicio = new Date("2026-09-28T12:00:00Z");
const minutos = (n: number) => new Date(inicio.getTime() + n * 60_000);

function errarVezes(vezes: number, instante: Date = inicio): EstadoTentativas | null {
  let estado: EstadoTentativas | null = null;
  for (let i = 0; i < vezes; i += 1) estado = registrarFalha(estado, instante);
  return estado;
}

describe("bloqueio por tentativas", () => {
  it("começa com 5 tentativas disponíveis", () => {
    expect(situacaoAcesso(null, inicio)).toEqual({ bloqueado: false, tentativasRestantes: MAX_TENTATIVAS });
  });

  it("desconta cada erro sem bloquear até o quinto", () => {
    const estado = errarVezes(4);
    expect(situacaoAcesso(estado, inicio)).toEqual({ bloqueado: false, tentativasRestantes: 1 });
  });

  it("bloqueia por 15 minutos no quinto erro", () => {
    const estado = errarVezes(5);
    expect(estado?.bloqueadoAte?.getTime()).toBe(inicio.getTime() + BLOQUEIO_MS);
    expect(situacaoAcesso(estado, minutos(14))).toMatchObject({ bloqueado: true });
  });

  it("libera tudo quando o bloqueio vence", () => {
    const estado = errarVezes(5);
    expect(situacaoAcesso(estado, minutos(15))).toEqual({ bloqueado: false, tentativasRestantes: MAX_TENTATIVAS });

    const primeiroErroDepois = registrarFalha(estado, minutos(16));
    expect(primeiroErroDepois.tentativas).toBe(1);
    expect(primeiroErroDepois.bloqueadoAte).toBeNull();
  });

  it("esquece erros antigos (mais de 15 minutos sem errar)", () => {
    const estado = errarVezes(4);
    expect(registrarFalha(estado, minutos(16)).tentativas).toBe(1);
  });
});

describe("identificação do IP", () => {
  it("guarda só o HMAC do IP, estável e dependente do segredo", () => {
    const hash = hashIp("200.1.2.3", "segredo-a");
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(hash).not.toContain("200.1.2.3");
    expect(hashIp("200.1.2.3", "segredo-a")).toBe(hash);
    expect(hashIp("200.1.2.3", "segredo-b")).not.toBe(hash);
  });

  it("lê o IP dos cabeçalhos da Vercel", () => {
    expect(ipDaRequisicao(new Headers({ "x-real-ip": "200.1.2.3", "x-forwarded-for": "9.9.9.9" }))).toBe("200.1.2.3");
    expect(ipDaRequisicao(new Headers({ "x-forwarded-for": "200.1.2.3, 10.0.0.1" }))).toBe("200.1.2.3");
    expect(ipDaRequisicao(new Headers())).toBe("desconhecido");
  });
});

describe("repositório em memória", () => {
  it("salva, lê e limpa", async () => {
    const repositorio = criarRepositorioTentativasEmMemoria();
    const estado = registrarFalha(null, inicio);
    await repositorio.salvar("abc", estado);
    expect(await repositorio.obter("abc")).toEqual(estado);
    await repositorio.limpar("abc");
    expect(await repositorio.obter("abc")).toBeNull();
  });
});
