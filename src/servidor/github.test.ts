import { describe, expect, it } from "vitest";
import { dispararVarreduraManual } from "./github";

const env = (extra: Record<string, string> = {}) =>
  ({ NODE_ENV: "test", GH_TOKEN: "github_pat_teste", GH_REPO: "usuaria/radar", ...extra }) as NodeJS.ProcessEnv;

function fetchFalso(status: number) {
  const chamadas: { url: string; init: RequestInit }[] = [];
  const fetchHttp = (async (url: string, init: RequestInit) => {
    chamadas.push({ url, init });
    return new Response(null, { status });
  }) as unknown as typeof fetch;
  return { fetchHttp, chamadas };
}

describe("disparo manual da varredura (workflow_dispatch)", () => {
  it("chama o workflow varredura.yml no main com origem manual e o token", async () => {
    const { fetchHttp, chamadas } = fetchFalso(204);
    expect(await dispararVarreduraManual(env(), fetchHttp)).toEqual({ ok: true });
    expect(chamadas[0].url).toBe("https://api.github.com/repos/usuaria/radar/actions/workflows/varredura.yml/dispatches");
    expect(chamadas[0].init.method).toBe("POST");
    expect(JSON.parse(String(chamadas[0].init.body))).toEqual({ ref: "main", inputs: { origem: "manual" } });
    const cabecalhos = chamadas[0].init.headers as Record<string, string>;
    expect(cabecalhos.Authorization).toBe("Bearer github_pat_teste");
    // Sem isso o fetch envia text/plain, e o GitHub pode não ler o corpo com o ref e as entradas.
    expect(cabecalhos["Content-Type"]).toBe("application/json");
  });

  it("sem GH_TOKEN ou com GH_REPO malformado, não chama o GitHub", async () => {
    const { fetchHttp, chamadas } = fetchFalso(204);
    expect(await dispararVarreduraManual(env({ GH_TOKEN: "" }), fetchHttp)).toMatchObject({ ok: false, motivo: "nao_configurado" });
    expect(await dispararVarreduraManual(env({ GH_REPO: "https://github.com/x" }), fetchHttp)).toMatchObject({ ok: false, motivo: "nao_configurado" });
    expect(chamadas).toHaveLength(0);
  });

  it.each([
    [404, "workflow_ausente"],
    [401, "sem_permissao"],
    [403, "sem_permissao"],
    [500, "erro"],
  ])("HTTP %i vira o motivo %s", async (status, motivo) => {
    const { fetchHttp } = fetchFalso(status);
    expect(await dispararVarreduraManual(env(), fetchHttp)).toMatchObject({ ok: false, motivo });
  });
});
