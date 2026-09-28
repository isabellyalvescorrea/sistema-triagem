/**
 * Tema do painel. O ESCURO é o padrão, independentemente do tema do aparelho; o claro é uma
 * opção manual em Configurações → Aparência, salva num cookie (por aparelho, por 1 ano).
 * O servidor lê o cookie e já envia o HTML no tema certo, sem piscar.
 */

export type Tema = "escuro" | "claro";

export const TEMA_PADRAO: Tema = "escuro";
export const COOKIE_TEMA = "radar-tema";
export const VALIDADE_COOKIE_TEMA_SEGUNDOS = 365 * 24 * 60 * 60;

/** Cor de fundo de cada tema: barra de status do celular, tela de abertura do PWA e theme-color. */
export const COR_FUNDO_TEMA: Record<Tema, string> = {
  escuro: "#0b0f17",
  claro: "#f5f6f8",
};

export function lerTema(valor: string | undefined): Tema {
  return valor === "claro" ? "claro" : TEMA_PADRAO;
}

/** Valor do atributo `data-theme` do <html>. */
export function atributoTema(tema: Tema): "dark" | "light" {
  return tema === "claro" ? "light" : "dark";
}
