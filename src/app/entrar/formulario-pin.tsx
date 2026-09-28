"use client";

import { useActionState, useEffect, useId, useRef, useState } from "react";
import { PIN_TAMANHO_MAX, PIN_TAMANHO_MIN } from "@/seguranca/regras-pin";
import { entrar, type EstadoEntrar } from "./acoes";

const ESTADO_INICIAL: EstadoEntrar = { status: "ocioso" };

function formatarRestante(ms: number): string {
  const totalSegundos = Math.max(0, Math.ceil(ms / 1000));
  const minutos = Math.floor(totalSegundos / 60);
  const segundos = totalSegundos % 60;
  return `${minutos}:${String(segundos).padStart(2, "0")}`;
}

/** Relógio que só anda enquanto `ativo` for verdadeiro (usado na contagem do bloqueio). */
function useAgora(ativo: boolean): number | null {
  const [agora, setAgora] = useState<number | null>(null);

  useEffect(() => {
    if (!ativo) return;
    const atualizar = () => setAgora(Date.now());
    const inicial = setTimeout(atualizar, 0);
    const intervalo = setInterval(atualizar, 1000);
    return () => {
      clearTimeout(inicial);
      clearInterval(intervalo);
    };
  }, [ativo]);

  return agora;
}

function IconeOlho({ aberto }: { aberto: boolean }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="size-5" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
      {aberto ? (
        <>
          <path d="M2.06 12.35a1 1 0 0 1 0-.7C3.48 8.1 7.4 5 12 5s8.52 3.1 9.94 6.65a1 1 0 0 1 0 .7C20.52 15.9 16.6 19 12 19s-8.52-3.1-9.94-6.65Z" />
          <circle cx="12" cy="12" r="3" />
        </>
      ) : (
        <>
          <path d="M10.73 5.08A10.4 10.4 0 0 1 12 5c4.6 0 8.52 3.1 9.94 6.65a1 1 0 0 1 0 .7 10.8 10.8 0 0 1-1.9 3.07" />
          <path d="M6.61 6.61A10.7 10.7 0 0 0 2.06 11.65a1 1 0 0 0 0 .7C3.48 15.9 7.4 19 12 19a10.4 10.4 0 0 0 5.39-1.61" />
          <path d="M9.88 9.88a3 3 0 0 0 4.24 4.24" />
          <path d="m2 2 20 20" />
        </>
      )}
    </svg>
  );
}

function IconeAlerta() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true" className="mt-0.5 size-4 shrink-0" fill="currentColor">
      <path fillRule="evenodd" d="M10 18a8 8 0 1 0 0-16 8 8 0 0 0 0 16Zm0-12a1 1 0 0 1 1 1v3.5a1 1 0 1 1-2 0V7a1 1 0 0 1 1-1Zm0 8.5a1.1 1.1 0 1 0 0-2.2 1.1 1.1 0 0 0 0 2.2Z" clipRule="evenodd" />
    </svg>
  );
}

function IconeCadeado() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true" className="mt-0.5 size-4 shrink-0" fill="currentColor">
      <path fillRule="evenodd" d="M10 2a4 4 0 0 0-4 4v2H5a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6a2 2 0 0 0-2-2h-1V6a4 4 0 0 0-4-4Zm2 6V6a2 2 0 1 0-4 0v2h4Z" clipRule="evenodd" />
    </svg>
  );
}

function Spinner() {
  return <span aria-hidden="true" className="size-4 animate-spin rounded-full border-2 border-current border-r-transparent" />;
}

export function FormularioPin({ destino }: { destino: string }) {
  const [estado, acao, enviando] = useActionState(entrar, ESTADO_INICIAL);
  const [mostrarPin, setMostrarPin] = useState(false);
  const campoRef = useRef<HTMLInputElement>(null);
  const idCampo = useId();
  const idAjuda = useId();
  const idMensagem = useId();

  const bloqueioInformado = estado.status === "bloqueado";
  const agora = useAgora(bloqueioInformado);
  const restanteMs = bloqueioInformado && agora !== null ? estado.bloqueadoAte - agora : null;
  const bloqueado = bloqueioInformado && (restanteMs === null || restanteMs > 0);
  const bloqueioEncerrado = bloqueioInformado && !bloqueado;

  useEffect(() => {
    if (estado.status === "erro" || bloqueioEncerrado) {
      campoRef.current?.focus();
    }
  }, [estado, bloqueioEncerrado]);

  const temErro = estado.status === "erro";
  const desabilitado = enviando || bloqueado;

  return (
    <form action={acao} className="flex flex-col gap-4" noValidate>
      <input type="hidden" name="de" value={destino} />

      <div className="flex flex-col gap-2">
        <label htmlFor={idCampo} className="text-sm font-medium">
          PIN
        </label>
        <div className="relative">
          <input
            ref={campoRef}
            id={idCampo}
            name="pin"
            type={mostrarPin ? "text" : "password"}
            inputMode="numeric"
            pattern="[0-9]*"
            autoComplete="current-password"
            autoFocus
            required
            minLength={PIN_TAMANHO_MIN}
            maxLength={PIN_TAMANHO_MAX}
            disabled={bloqueado}
            aria-invalid={temErro || undefined}
            aria-describedby={`${idAjuda}${temErro || bloqueioInformado ? ` ${idMensagem}` : ""}`}
            placeholder="••••••"
            className="h-14 w-full rounded-xl border border-borda-controle bg-superficie pl-4 pr-14 font-mono text-xl tracking-[0.35em] text-texto shadow-sm transition-[border-color,box-shadow] duration-150 placeholder:tracking-[0.35em] placeholder:text-texto-suave hover:border-texto-suave focus:border-destaque focus:outline-none focus:ring-4 focus:ring-destaque/20 disabled:cursor-not-allowed disabled:opacity-60 aria-invalid:border-nota-baixa aria-invalid:focus:ring-nota-baixa/20"
          />
          <button
            type="button"
            onClick={() => setMostrarPin((valor) => !valor)}
            aria-label={mostrarPin ? "Ocultar PIN" : "Mostrar PIN"}
            aria-pressed={mostrarPin}
            aria-controls={idCampo}
            disabled={bloqueado}
            className="absolute right-1.5 top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-lg text-texto-suave transition-colors duration-150 hover:bg-superficie-sutil hover:text-texto disabled:pointer-events-none disabled:opacity-50"
          >
            <IconeOlho aberto={!mostrarPin} />
          </button>
        </div>
        <p id={idAjuda} className="text-xs text-texto-suave">
          De {PIN_TAMANHO_MIN} a {PIN_TAMANHO_MAX} números.
        </p>
      </div>

      <div id={idMensagem} aria-live="polite" aria-atomic="true">
        {estado.status === "erro" && (
          <p role="alert" className="flex gap-2 rounded-xl bg-nota-baixa-fundo px-3.5 py-3 text-sm text-nota-baixa">
            <IconeAlerta />
            <span>
              {estado.mensagem}
              {estado.tentativasRestantes !== undefined && (
                <>
                  {" "}
                  {estado.tentativasRestantes === 1
                    ? "Resta 1 tentativa antes do bloqueio."
                    : `Restam ${estado.tentativasRestantes} tentativas antes do bloqueio.`}
                </>
              )}
            </span>
          </p>
        )}
        {bloqueado && (
          <p role="alert" className="flex gap-2 rounded-xl bg-nota-media-fundo px-3.5 py-3 text-sm text-nota-media">
            <IconeCadeado />
            <span>
              Muitas tentativas erradas. Tente de novo em{" "}
              <strong className="font-semibold tabular-nums">
                {restanteMs === null ? "15 minutos" : formatarRestante(restanteMs)}
              </strong>
              .
            </span>
          </p>
        )}
        {bloqueioEncerrado && (
          <p className="rounded-xl bg-nota-alta-fundo px-3.5 py-3 text-sm text-nota-alta">
            O bloqueio terminou. Você já pode tentar de novo.
          </p>
        )}
      </div>

      <button
        type="submit"
        disabled={desabilitado}
        className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-destaque px-5 text-base font-semibold text-destaque-contraste shadow-cartao transition-[background-color,box-shadow,transform] duration-150 hover:bg-destaque-hover hover:shadow-cartao-elevado active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:bg-destaque disabled:hover:shadow-cartao disabled:active:scale-100"
      >
        {enviando ? (
          <>
            <Spinner />
            Entrando…
          </>
        ) : (
          "Entrar"
        )}
      </button>
    </form>
  );
}
