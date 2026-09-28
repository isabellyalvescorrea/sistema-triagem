import { describe, expect, it } from 'vitest';
import { USER_AGENT, criarClienteHttp } from './http';

const contexto = { fonte: '99freelas', etapa: 'listar' };

function relogioFalso() {
  let agora = 1_000_000;
  const esperas: number[] = [];
  return {
    agora: () => agora,
    esperar: async (ms: number) => {
      esperas.push(Math.round(ms));
      agora += ms;
    },
    avancar: (ms: number) => {
      agora += ms;
    },
    esperas,
  };
}

function fetchRoteirizado(respostas: (() => Response | Promise<Response>)[]) {
  const requisicoes: Request[] = [];
  const fetchFalso: typeof fetch = async (entrada, init) => {
    requisicoes.push(new Request(entrada, init));
    const proxima = respostas.shift();
    if (!proxima) throw new Error('sem resposta roteirizada');
    return proxima();
  };
  return { fetchFalso, requisicoes };
}

const html = (corpo = '<html>ok</html>', status = 200) => () => new Response(corpo, { status });

describe('cliente HTTP da coleta', () => {
  it('se identifica com User-Agent honesto e pede HTML em português', async () => {
    const { fetchFalso, requisicoes } = fetchRoteirizado([html()]);
    const cliente = criarClienteHttp({ fetch: fetchFalso });
    await expect(cliente.obterHtml('https://exemplo.com/a', contexto)).resolves.toBe('<html>ok</html>');

    expect(requisicoes[0].headers.get('user-agent')).toBe(USER_AGENT);
    expect(USER_AGENT).toMatch(/^RadarDeFreelas\//);
    expect(requisicoes[0].headers.get('accept-language')).toMatch(/^pt-BR/);
    expect(requisicoes[0].headers.get('cookie')).toBeNull();
  });

  it('espera de 2 a 5 segundos entre requisições', async () => {
    const relogio = relogioFalso();
    const { fetchFalso } = fetchRoteirizado([html(), html(), html()]);
    let sorteio = 0;
    const sorteios = [0, 1];
    const cliente = criarClienteHttp({
      fetch: fetchFalso,
      agora: relogio.agora,
      esperar: relogio.esperar,
      aleatorio: () => sorteios[sorteio++],
    });

    await cliente.obterHtml('https://exemplo.com/1', contexto); // primeira: sem espera
    await cliente.obterHtml('https://exemplo.com/2', contexto); // sorteio 0 → 2 s
    await cliente.obterHtml('https://exemplo.com/3', contexto); // sorteio 1 → 5 s
    expect(relogio.esperas).toEqual([2000, 5000]);
  });

  it('não espera de novo se o intervalo já passou (ex.: parsing demorado)', async () => {
    const relogio = relogioFalso();
    const { fetchFalso } = fetchRoteirizado([html(), html()]);
    const cliente = criarClienteHttp({ fetch: fetchFalso, agora: relogio.agora, esperar: relogio.esperar, aleatorio: () => 0.5 });

    await cliente.obterHtml('https://exemplo.com/1', contexto);
    relogio.avancar(6000);
    await cliente.obterHtml('https://exemplo.com/2', contexto);
    expect(relogio.esperas).toEqual([]);
  });

  it('tenta de novo uma vez em erro 5xx, também respeitando o intervalo', async () => {
    const relogio = relogioFalso();
    const { fetchFalso, requisicoes } = fetchRoteirizado([html('', 503), html('<html>voltou</html>')]);
    const cliente = criarClienteHttp({ fetch: fetchFalso, agora: relogio.agora, esperar: relogio.esperar, aleatorio: () => 0 });

    await expect(cliente.obterHtml('https://exemplo.com/a', contexto)).resolves.toBe('<html>voltou</html>');
    expect(requisicoes).toHaveLength(2);
    expect(relogio.esperas).toEqual([2000]);
  });

  it('não insiste em 429 (pedido do site para diminuir o ritmo) nem em 404', async () => {
    for (const status of [429, 404, 403]) {
      const { fetchFalso, requisicoes } = fetchRoteirizado([html('', status), html()]);
      const cliente = criarClienteHttp({ fetch: fetchFalso });
      await expect(cliente.obterHtml('https://exemplo.com/a', contexto)).rejects.toMatchObject({
        name: 'ErroColeta',
        status,
      });
      expect(requisicoes).toHaveLength(1);
    }
  });

  it('erro de rede vira ErroColeta com fonte, etapa e URL, após uma segunda tentativa', async () => {
    const falhaRede = () => Promise.reject(new TypeError('fetch failed'));
    const { fetchFalso, requisicoes } = fetchRoteirizado([falhaRede, falhaRede]);
    const cliente = criarClienteHttp({ fetch: fetchFalso, esperar: async () => {} });

    await expect(cliente.obterHtml('https://exemplo.com/a', contexto)).rejects.toThrow(
      '[99freelas] listar (2ª tentativa): falha de rede: fetch failed (https://exemplo.com/a)',
    );
    expect(requisicoes).toHaveLength(2);
  });
});
