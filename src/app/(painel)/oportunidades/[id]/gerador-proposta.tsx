"use client";

import { useEffect, useId, useRef, useState } from "react";
import { IconeCheck, IconeCopiar, IconeFaisca } from "@/components/icones";

interface Rascunho {
  texto: string;
  modelo: string | null;
}

export function GeradorProposta({ oportunidadeId, ultimoRascunho }: { oportunidadeId: string; ultimoRascunho: string | null }) {
  const [rascunho, setRascunho] = useState<Rascunho | null>(ultimoRascunho ? { texto: ultimoRascunho, modelo: null } : null);
  const [gerando, setGerando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [copiado, setCopiado] = useState(false);
  const idTexto = useId();
  const campo = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!copiado) return;
    const tempo = setTimeout(() => setCopiado(false), 2000);
    return () => clearTimeout(tempo);
  }, [copiado]);

  async function gerar() {
    setGerando(true);
    setErro(null);
    try {
      const resposta = await fetch("/api/propostas", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ oportunidadeId }),
      });
      const dados = (await resposta.json().catch(() => ({}))) as { texto?: string; modelo?: string; mensagem?: string };
      if (!resposta.ok || !dados.texto) {
        setErro(dados.mensagem ?? "Não foi possível gerar a proposta.");
        return;
      }
      setRascunho({ texto: dados.texto, modelo: dados.modelo ?? null });
      requestAnimationFrame(() => campo.current?.focus());
    } catch {
      setErro("Sem conexão com o servidor. Tente de novo.");
    } finally {
      setGerando(false);
    }
  }

  async function copiar() {
    if (!rascunho) return;
    try {
      await navigator.clipboard.writeText(rascunho.texto);
      setCopiado(true);
    } catch {
      campo.current?.select();
      setErro("Não deu para copiar automaticamente: o texto foi selecionado, use Ctrl+C.");
    }
  }

  const palavras = rascunho ? rascunho.texto.trim().split(/\s+/).filter(Boolean).length : 0;

  return (
    <div className="space-y-3">
      {rascunho && (
        <div>
          <label htmlFor={idTexto} className="sr-only">
            Rascunho da proposta (editável)
          </label>
          <textarea
            id={idTexto}
            ref={campo}
            value={rascunho.texto}
            onChange={(evento) => setRascunho({ ...rascunho, texto: evento.target.value })}
            rows={10}
            className="block w-full resize-y rounded-xl border border-borda-controle bg-superficie-sutil p-3.5 text-sm leading-relaxed text-texto transition-[border-color,box-shadow] focus:border-destaque focus:outline-none focus:ring-4 focus:ring-destaque/20"
          />
          <p className="mt-1.5 text-xs text-texto-suave">
            {palavras} palavras · edite à vontade antes de copiar{rascunho.modelo ? ` · gerado por ${rascunho.modelo}` : ""}
          </p>
        </div>
      )}

      <div className="flex flex-col gap-2 sm:flex-row">
        <button
          type="button"
          onClick={gerar}
          disabled={gerando}
          aria-busy={gerando}
          className={`inline-flex h-11 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold transition-[background-color,box-shadow] disabled:cursor-not-allowed disabled:opacity-60 ${
            rascunho
              ? "border border-borda-controle bg-superficie text-texto hover:bg-superficie-sutil"
              : "bg-destaque text-destaque-contraste shadow-cartao hover:bg-destaque-hover hover:shadow-cartao-elevado"
          }`}
        >
          <IconeFaisca tamanho="size-4" className={gerando ? "animate-spin motion-reduce:animate-none" : ""} />
          {gerando ? "Escrevendo…" : rascunho ? "Gerar outra versão" : "Gerar proposta"}
        </button>
        {rascunho && (
          <button
            type="button"
            onClick={copiar}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-destaque px-4 text-sm font-semibold text-destaque-contraste shadow-cartao transition-[background-color,box-shadow] hover:bg-destaque-hover hover:shadow-cartao-elevado"
          >
            {copiado ? <IconeCheck tamanho="size-4" /> : <IconeCopiar tamanho="size-4" />}
            {copiado ? "Copiado!" : "Copiar"}
          </button>
        )}
      </div>

      <p aria-live="polite" className="min-h-5 text-xs">
        {erro ? <span className="text-nota-baixa">{erro}</span> : <span className="text-texto-suave">Usa 1 requisição da cota diária de IA.</span>}
      </p>
    </div>
  );
}
