import { describe, expect, it } from "vitest";
import { createClient } from "@supabase/supabase-js";
import { criarRepositorioTentativasNoBanco, estadoParaLinha, linhaParaEstado } from "./tentativas-banco";
import { registrarFalha } from "./tentativas";

describe("tentativas no banco (conversão de linhas)", () => {
  const ipHash = "c".repeat(64);
  const agora = new Date("2026-09-28T12:00:00.000Z");

  it("ida e volta preserva o estado", () => {
    let estado = registrarFalha(null, agora);
    for (let i = 0; i < 4; i += 1) estado = registrarFalha(estado, agora);

    const linha = estadoParaLinha(ipHash, estado);
    expect(linha).toEqual({
      ip_hash: ipHash,
      tentativas: 5,
      bloqueado_ate: "2026-09-28T12:15:00.000Z",
      ultima_falha_em: "2026-09-28T12:00:00.000Z",
    });
    expect(linhaParaEstado(linha)).toEqual(estado);
  });

  it("aceita bloqueio nulo e timestamps no formato do Postgres", () => {
    expect(
      linhaParaEstado({ tentativas: 1, bloqueado_ate: null, ultima_falha_em: "2026-09-28T12:00:00+00:00" }),
    ).toEqual({ tentativas: 1, bloqueadoAte: null, ultimaFalhaEm: agora });
  });

  it("recusa linha malformada", () => {
    expect(() => linhaParaEstado({ tentativas: -1, bloqueado_ate: null, ultima_falha_em: "x" })).toThrow();
    expect(() => linhaParaEstado(null)).toThrow();
  });
});

describe("tentativas no banco (requisições ao Supabase)", () => {
  interface Chamada {
    metodo: string;
    url: URL;
    corpo: unknown;
    cabecalhos: Headers;
  }

  function clienteFalso(resposta: { status: number; corpo: unknown }) {
    const chamadas: Chamada[] = [];
    const fetchFalso: typeof fetch = async (entrada, init) => {
      const requisicao = new Request(entrada, init);
      const texto = await requisicao.text();
      chamadas.push({
        metodo: requisicao.method,
        url: new URL(requisicao.url),
        corpo: texto ? JSON.parse(texto) : null,
        cabecalhos: requisicao.headers,
      });
      const semCorpo = resposta.status === 204 || resposta.corpo === null;
      return new Response(semCorpo ? null : JSON.stringify(resposta.corpo), {
        status: resposta.status,
        headers: { "content-type": "application/json" },
      });
    };
    const db = createClient("https://projeto.supabase.co", "chave-de-teste", {
      auth: { persistSession: false },
      global: { fetch: fetchFalso },
    });
    return { repositorio: criarRepositorioTentativasNoBanco(db), chamadas };
  }

  const ipHash = "d".repeat(64);

  it("obter consulta a tabela pelo ip_hash e converte a linha", async () => {
    const { repositorio, chamadas } = clienteFalso({
      status: 200,
      corpo: [{ tentativas: 3, bloqueado_ate: null, ultima_falha_em: "2026-09-28T12:00:00+00:00" }],
    });
    const estado = await repositorio.obter(ipHash);

    expect(estado).toEqual({ tentativas: 3, bloqueadoAte: null, ultimaFalhaEm: new Date("2026-09-28T12:00:00Z") });
    expect(chamadas).toHaveLength(1);
    expect(chamadas[0].metodo).toBe("GET");
    expect(chamadas[0].url.pathname).toBe("/rest/v1/tentativas_acesso");
    expect(chamadas[0].url.searchParams.get("ip_hash")).toBe(`eq.${ipHash}`);
    expect(chamadas[0].url.searchParams.get("select")).toBe("tentativas,bloqueado_ate,ultima_falha_em");
  });

  it("obter devolve null quando não há registro", async () => {
    // O PostgREST devolve lista vazia; maybeSingle converte em null.
    const { repositorio } = clienteFalso({ status: 200, corpo: [] });
    await expect(repositorio.obter(ipHash)).resolves.toBeNull();
  });

  it("salvar faz upsert com a coluna ultima_falha_em", async () => {
    const { repositorio, chamadas } = clienteFalso({ status: 201, corpo: null });
    const estado = registrarFalha(null, new Date("2026-09-28T12:00:00Z"));
    await repositorio.salvar(ipHash, estado);

    expect(chamadas[0].metodo).toBe("POST");
    expect(chamadas[0].url.pathname).toBe("/rest/v1/tentativas_acesso");
    expect(chamadas[0].cabecalhos.get("prefer")).toContain("resolution=merge-duplicates");
    expect(chamadas[0].corpo).toEqual({
      ip_hash: ipHash,
      tentativas: 1,
      bloqueado_ate: null,
      ultima_falha_em: "2026-09-28T12:00:00.000Z",
    });
  });

  it("limpar apaga só o registro do IP", async () => {
    const { repositorio, chamadas } = clienteFalso({ status: 204, corpo: null });
    await repositorio.limpar(ipHash);
    expect(chamadas[0].metodo).toBe("DELETE");
    expect(chamadas[0].url.searchParams.get("ip_hash")).toBe(`eq.${ipHash}`);
  });

  it("erro do banco vira exceção com contexto (o login falha fechado)", async () => {
    const { repositorio } = clienteFalso({ status: 500, corpo: { code: "XX000", message: "banco fora do ar" } });
    await expect(repositorio.obter(ipHash)).rejects.toThrow(/ler tentativas de acesso: banco fora do ar/);
  });
});
