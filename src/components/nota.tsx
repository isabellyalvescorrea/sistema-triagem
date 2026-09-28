import { faixaNota } from "@/core/formato";

const CORES = {
  alta: "bg-nota-alta-fundo text-nota-alta ring-nota-alta/25",
  media: "bg-nota-media-fundo text-nota-media ring-nota-media/25",
  baixa: "bg-nota-baixa-fundo text-nota-baixa ring-nota-baixa/25",
} as const;

const DESCRICAO = { alta: "alta", media: "média", baixa: "baixa" } as const;

/** Nota de 0 a 100 com cor por faixa (alta ≥ 70, média 40–69, baixa < 40). */
export function Nota({ valor, tamanho = "md" }: { valor: number | null; tamanho?: "md" | "lg" }) {
  if (valor === null) {
    return (
      <span className="inline-grid size-11 shrink-0 place-items-center rounded-xl bg-superficie-sutil text-xs font-medium text-texto-suave">
        —
      </span>
    );
  }
  const faixa = faixaNota(valor);
  const dimensao = tamanho === "lg" ? "size-16 text-2xl rounded-2xl" : "size-11 text-base rounded-xl";
  return (
    <span
      className={`inline-grid shrink-0 place-items-center font-semibold tabular-nums ring-1 ring-inset ${dimensao} ${CORES[faixa]}`}
      aria-label={`Nota ${valor} de 100, faixa ${DESCRICAO[faixa]}`}
      title={`Nota ${valor}/100`}
    >
      {valor}
    </span>
  );
}
