import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { COR_FUNDO_TEMA, atributoTema, lerTema } from "./tema";

/**
 * Contraste WCAG 2.2 AA dos tokens de cor, lidos direto do globals.css, nos dois temas.
 * Texto: 4,5:1. Componentes de interface (borda de campo, anel de foco, borda de erro): 3:1.
 */

const css = readFileSync(join(__dirname, "app", "globals.css"), "utf8");

function tokens(seletor: string): Record<string, string> {
  const inicio = css.indexOf(`${seletor} {`);
  const bloco = css.slice(inicio, css.indexOf("}", inicio));
  return Object.fromEntries([...bloco.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6})/gi)].map(([, nome, cor]) => [nome, cor]));
}

function luminancia(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const canal = parseInt(hex.slice(i, i + 2), 16) / 255;
    return canal <= 0.03928 ? canal / 12.92 : ((canal + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contraste(a: string, b: string): number {
  const [clara, escura] = [luminancia(a), luminancia(b)].sort((x, y) => y - x);
  return (clara + 0.05) / (escura + 0.05);
}

/** [cor do texto, fundo, onde aparece] */
const TEXTOS: [string, string, string][] = [
  ["texto", "fundo", "títulos e textos da página"],
  ["texto", "superficie", "textos dos cards"],
  ["texto", "superficie-sutil", "dados do detalhe, hover de botões secundários"],
  ["texto", "destaque-sutil", "avisos informativos"],
  ["texto-suave", "fundo", "descrições da página"],
  ["texto-suave", "superficie", "textos secundários dos cards"],
  ["texto-suave", "superficie-sutil", "etiquetas neutras (Vista, Desativado)"],
  ["texto", "superficie-sutil", "passos do caminho no guia de instalação"],
  ["destaque", "fundo", "links"],
  ["destaque", "superficie", "links nos cards (Ver todas, Editar)"],
  ["destaque", "destaque-sutil", "item ativo do menu, hover de links, status marcado"],
  ["destaque-contraste", "destaque", "botões principais, filtros selecionados"],
  ["destaque-contraste", "destaque-hover", "hover dos botões principais"],
  ["nota-alta", "nota-alta-fundo", "nota alta, Encaixa, Funcionando"],
  ["nota-media", "nota-media-fundo", "nota média, Talvez, alertas"],
  ["nota-baixa", "nota-baixa-fundo", "nota baixa, erros, Isso não servia marcado"],
  ["nota-alta", "superficie", "mensagens de sucesso nos formulários"],
  ["nota-baixa", "superficie", "mensagens de erro nos formulários"],
  ["nota-media", "superficie", "avisos de atenção"],
];

/** [cor da borda/indicador, fundo, onde aparece] */
const COMPONENTES: [string, string, string][] = [
  ["foco", "fundo", "anel de foco sobre a página"],
  ["foco", "superficie", "anel de foco sobre cards"],
  ["foco", "superficie-sutil", "anel de foco sobre áreas sutis"],
  ["borda-controle", "superficie", "borda de campos de formulário e opções não marcadas"],
  ["borda-controle", "fundo", "borda de campos fora de cards (PIN)"],
  ["destaque", "superficie", "borda de campo focado e opção marcada"],
  ["nota-baixa", "superficie", "borda de campo com erro"],
  ["texto-suave", "destaque-sutil", "botão de dispensar o convite de notificações"],
  ["borda-controle", "superficie-sutil", "círculo dos passos do guia sobre áreas sutis"],
];

describe.each([
  ["escuro (padrão)", ":root"],
  ["claro (opção manual)", ':root[data-theme="light"]'],
])("contraste WCAG AA no tema %s", (_nome, seletor) => {
  const cores = tokens(seletor);

  it("todos os tokens usados existem no tema", () => {
    for (const [a, b] of [...TEXTOS, ...COMPONENTES]) {
      expect(cores[a], a).toBeDefined();
      expect(cores[b], b).toBeDefined();
    }
  });

  it.each(TEXTOS)("texto %s sobre %s (%s) ≥ 4,5:1", (texto, fundo) => {
    expect(contraste(cores[texto], cores[fundo])).toBeGreaterThanOrEqual(4.5);
  });

  it.each(COMPONENTES)("componente %s sobre %s (%s) ≥ 3:1", (borda, fundo) => {
    expect(contraste(cores[borda], cores[fundo])).toBeGreaterThanOrEqual(3);
  });
});

describe("tema padrão", () => {
  it("é o escuro, a menos que a usuária escolha o claro", () => {
    expect(lerTema(undefined)).toBe("escuro");
    expect(lerTema("qualquer")).toBe("escuro");
    expect(lerTema("claro")).toBe("claro");
    expect(atributoTema(lerTema(undefined))).toBe("dark");
  });

  it("as cores de fundo do tema batem com o CSS (theme-color e manifest)", () => {
    expect(COR_FUNDO_TEMA.escuro).toBe(tokens(":root").fundo);
    expect(COR_FUNDO_TEMA.claro).toBe(tokens(':root[data-theme="light"]').fundo);
  });

  it("o CSS não depende mais do tema do aparelho", () => {
    expect(css).not.toMatch(/prefers-color-scheme/);
  });
});
