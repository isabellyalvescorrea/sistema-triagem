import type { Complexidade, StatusOportunidade, Veredito } from "@/core/tipos";
import { modalidades } from "@/modalidades";

/** Textos exibidos no painel para os valores internos. */

export const ROTULO_STATUS: Record<StatusOportunidade, string> = {
  nova: "Nova",
  vista: "Vista",
  proposta_enviada: "Proposta enviada",
  descartada: "Descartada",
  pendente_analise: "Aguardando análise",
};

export const ROTULO_VEREDITO: Record<Veredito, string> = {
  encaixa: "Encaixa",
  talvez: "Talvez",
  nao_encaixa: "Não encaixa",
};

export const ROTULO_COMPLEXIDADE: Record<Complexidade, string> = {
  simples: "Simples",
  media: "Média",
  alta: "Alta",
};

const NOMES_FONTES = new Map(modalidades.flatMap((modalidade) => modalidade.fontes.map((fonte) => [fonte.id, fonte.nome])));

export function nomeFonte(id: string): string {
  return NOMES_FONTES.get(id) ?? id;
}

export function fontesRegistradas(): { id: string; nome: string }[] {
  return [...NOMES_FONTES].map(([id, nome]) => ({ id, nome }));
}
