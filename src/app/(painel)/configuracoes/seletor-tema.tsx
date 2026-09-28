"use client";

import { useState, useTransition } from "react";
import type { Tema } from "@/tema";
import { definirTema } from "../acoes";

const OPCOES: { valor: Tema; titulo: string; descricao: string; amostra: { fundo: string; cartao: string; texto: string } }[] = [
  {
    valor: "escuro",
    titulo: "Escuro",
    descricao: "Padrão. Mais confortável à noite e economiza bateria em telas OLED.",
    amostra: { fundo: "#0b0f17", cartao: "#131a26", texto: "#e8ebf1" },
  },
  {
    valor: "claro",
    titulo: "Claro",
    descricao: "Opção manual para ambientes muito iluminados.",
    amostra: { fundo: "#f5f6f8", cartao: "#ffffff", texto: "#0f1728" },
  },
];

/** Aplica o tema na página já aberta, sem esperar o servidor. */
function aplicarNoDocumento(tema: Tema) {
  document.documentElement.setAttribute("data-theme", tema === "claro" ? "light" : "dark");
}

export function SeletorTema({ atual }: { atual: Tema }) {
  const [tema, setTema] = useState<Tema>(atual);
  const [pendente, iniciar] = useTransition();
  const [mensagem, setMensagem] = useState<{ texto: string; erro: boolean } | null>(null);

  function escolher(novo: Tema) {
    if (novo === tema) return;
    const anterior = tema;
    setTema(novo);
    // Aplica na hora; o servidor confirma e grava o cookie.
    aplicarNoDocumento(novo);
    iniciar(async () => {
      const resultado = await definirTema(novo);
      if (!resultado.ok) {
        setTema(anterior);
        aplicarNoDocumento(anterior);
      }
      setMensagem({ texto: resultado.mensagem, erro: !resultado.ok });
    });
  }

  return (
    <div>
      <div role="radiogroup" aria-label="Tema do painel" className="grid gap-3 sm:grid-cols-2">
        {OPCOES.map((opcao) => {
          const marcado = tema === opcao.valor;
          return (
            <button
              key={opcao.valor}
              type="button"
              role="radio"
              aria-checked={marcado}
              disabled={pendente}
              onClick={() => escolher(opcao.valor)}
              className={`flex min-h-11 items-center gap-4 rounded-2xl border p-3.5 text-left transition-[border-color,background-color,box-shadow] disabled:cursor-wait ${
                marcado
                  ? "border-destaque bg-destaque-sutil shadow-cartao"
                  : "border-borda-controle bg-superficie hover:border-texto-suave hover:bg-superficie-sutil"
              }`}
            >
              <span
                aria-hidden="true"
                className="grid h-12 w-16 shrink-0 place-items-center rounded-lg border border-borda"
                style={{ background: opcao.amostra.fundo }}
              >
                <span className="h-6 w-10 rounded-md" style={{ background: opcao.amostra.cartao, boxShadow: `inset 0 -3px 0 ${opcao.amostra.texto}33` }} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2 font-medium">
                  {opcao.titulo}
                  {marcado && <span className="rounded-full bg-destaque px-2 py-0.5 text-xs font-semibold text-destaque-contraste">Ativo</span>}
                </span>
                <span className="mt-0.5 block text-sm text-texto-suave">{opcao.descricao}</span>
              </span>
            </button>
          );
        })}
      </div>
      <p aria-live="polite" className={`mt-2 text-xs empty:hidden ${mensagem?.erro ? "text-nota-baixa" : "text-texto-suave"}`}>
        {mensagem?.texto}
      </p>
    </div>
  );
}
