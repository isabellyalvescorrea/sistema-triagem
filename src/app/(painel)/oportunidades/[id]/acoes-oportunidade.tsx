"use client";

import { useState, useTransition } from "react";
import { IconeCheck, IconePolegarBaixo, IconePolegarCima } from "@/components/icones";
import { alterarStatus, darFeedback } from "../../acoes";

type StatusEditavel = "nova" | "vista" | "proposta_enviada" | "descartada";
type Feedback = "servia" | "nao_servia" | null;

const OPCOES_STATUS: { valor: StatusEditavel; texto: string }[] = [
  { valor: "vista", texto: "Vista" },
  { valor: "proposta_enviada", texto: "Proposta enviada" },
  { valor: "descartada", texto: "Descartada" },
];

function Mensagem({ texto, erro }: { texto: string | null; erro: boolean }) {
  return (
    <p aria-live="polite" className={`min-h-5 text-xs ${erro ? "text-nota-baixa" : "text-texto-suave"}`}>
      {texto}
    </p>
  );
}

export function AcoesStatus({ id, statusAtual }: { id: string; statusAtual: string }) {
  const [status, setStatus] = useState(statusAtual);
  const [pendente, iniciar] = useTransition();
  const [mensagem, setMensagem] = useState<{ texto: string; erro: boolean } | null>(null);

  function escolher(novo: StatusEditavel) {
    const anterior = status;
    const destino = novo === status ? "vista" : novo; // tocar de novo desfaz
    setStatus(destino);
    iniciar(async () => {
      const resultado = await alterarStatus(id, destino);
      if (!resultado.ok) setStatus(anterior);
      setMensagem({ texto: resultado.mensagem, erro: !resultado.ok });
    });
  }

  return (
    <div>
      <div role="group" aria-label="Status da oportunidade" className="grid grid-cols-3 gap-2">
        {OPCOES_STATUS.map((opcao) => {
          const marcado = status === opcao.valor;
          return (
            <button
              key={opcao.valor}
              type="button"
              aria-pressed={marcado}
              disabled={pendente}
              onClick={() => escolher(opcao.valor)}
              className={`inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border px-2 py-2 text-center text-sm font-medium leading-tight transition-colors disabled:opacity-60 ${
                marcado
                  ? "border-destaque bg-destaque-sutil text-destaque"
                  : "border-borda-controle bg-superficie text-texto-suave hover:border-texto-suave hover:text-texto"
              }`}
            >
              {marcado && <IconeCheck tamanho="size-4" />}
              {opcao.texto}
            </button>
          );
        })}
      </div>
      <Mensagem texto={mensagem?.texto ?? null} erro={mensagem?.erro ?? false} />
    </div>
  );
}

export function AcoesFeedback({ id, atual, somenteServia = false }: { id: string; atual: Feedback; somenteServia?: boolean }) {
  const [feedback, setFeedback] = useState<Feedback>(atual);
  const [pendente, iniciar] = useTransition();
  const [mensagem, setMensagem] = useState<{ texto: string; erro: boolean } | null>(null);

  function escolher(tipo: Exclude<Feedback, null>) {
    const anterior = feedback;
    const novo = feedback === tipo ? null : tipo;
    setFeedback(novo);
    iniciar(async () => {
      const resultado = await darFeedback(id, novo);
      if (!resultado.ok) setFeedback(anterior);
      setMensagem({ texto: resultado.mensagem, erro: !resultado.ok });
    });
  }

  const botao = (tipo: Exclude<Feedback, null>, texto: string, Icone: typeof IconePolegarCima) => {
    const marcado = feedback === tipo;
    return (
      <button
        type="button"
        aria-pressed={marcado}
        disabled={pendente}
        onClick={() => escolher(tipo)}
        className={`inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl border px-3 text-sm font-medium transition-colors disabled:opacity-60 ${
          marcado
            ? tipo === "servia"
              ? "border-nota-alta bg-nota-alta-fundo text-nota-alta"
              : "border-nota-baixa bg-nota-baixa-fundo text-nota-baixa"
            : "border-borda-controle bg-superficie text-texto-suave hover:border-texto-suave hover:text-texto"
        }`}
      >
        <Icone tamanho="size-4" />
        {texto}
      </button>
    );
  };

  return (
    <div>
      <div role="group" aria-label="Feedback para a IA" className="flex gap-2">
        {botao("servia", "Isso servia", IconePolegarCima)}
        {!somenteServia && botao("nao_servia", "Não servia", IconePolegarBaixo)}
      </div>
      <Mensagem texto={mensagem?.texto ?? null} erro={mensagem?.erro ?? false} />
    </div>
  );
}
