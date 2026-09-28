"use client";

import { useState, useTransition } from "react";

type Resultado = { ok: boolean; mensagem: string };

/** Botão que chama uma Server Function já com os argumentos (via .bind) e mostra o resultado. */
export function BotaoAcao({
  acao,
  rotulo,
  rotuloPendente = "Salvando…",
  variante = "secundario",
}: {
  acao: () => Promise<Resultado>;
  rotulo: string;
  rotuloPendente?: string;
  variante?: "secundario" | "perigo";
}) {
  const [pendente, iniciar] = useTransition();
  const [resultado, setResultado] = useState<Resultado | null>(null);

  const estilos = {
    secundario: "border-borda-controle bg-superficie text-texto hover:bg-superficie-sutil",
    perigo: "border-nota-baixa/40 bg-superficie text-nota-baixa hover:bg-nota-baixa-fundo",
  } as const;

  return (
    <div className="flex flex-col items-start gap-1">
      <button
        type="button"
        disabled={pendente}
        aria-busy={pendente}
        onClick={() => iniciar(async () => setResultado(await acao()))}
        className={`inline-flex h-11 items-center rounded-xl border px-4 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${estilos[variante]}`}
      >
        {pendente ? rotuloPendente : rotulo}
      </button>
      <p aria-live="polite" className={`text-xs ${resultado && !resultado.ok ? "text-nota-baixa" : "text-texto-suave"}`}>
        {resultado?.mensagem}
      </p>
    </div>
  );
}
