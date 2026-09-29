"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { IconeFechar, IconeSino } from "./icones";
import { ehIosNoNavegador, registrarServiceWorker, suportaPush } from "./push-navegador";

const CHAVE_DISPENSADO = "radar-convite-notificacoes-dispensado";

function lerDispensado(): boolean {
  try {
    return localStorage.getItem(CHAVE_DISPENSADO) === "1";
  } catch {
    return false;
  }
}

/** Este aparelho ainda não recebe notificações (e poderia)? */
async function deveConvidar(): Promise<boolean> {
  if (lerDispensado()) return false;
  if (ehIosNoNavegador()) return true;
  if (!suportaPush() || Notification.permission === "denied") return false;
  const registro = await registrarServiceWorker().catch(() => null);
  const inscricao = await registro?.pushManager.getSubscription();
  return !inscricao || Notification.permission !== "granted";
}

/**
 * Guia de primeiro acesso no painel (seção 10): enquanto este aparelho não recebe notificações,
 * convida a configurar. Some ao ativar ou ao dispensar (lembrado só neste aparelho).
 */
export function ConviteNotificacoes() {
  const [visivel, setVisivel] = useState(false);

  useEffect(() => {
    let ativo = true;
    deveConvidar().then((convidar) => {
      if (ativo) setVisivel(convidar);
    });
    return () => {
      ativo = false;
    };
  }, []);

  if (!visivel) return null;

  function dispensar() {
    try {
      localStorage.setItem(CHAVE_DISPENSADO, "1");
    } catch {
      // Sem armazenamento (aba anônima): some só nesta visita.
    }
    setVisivel(false);
  }

  return (
    <section
      aria-labelledby="convite-notificacoes-titulo"
      className="relative flex flex-col gap-4 rounded-2xl border border-destaque/30 bg-destaque-sutil p-4 pr-14 sm:flex-row sm:items-center sm:p-5 sm:pr-16"
    >
      <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-destaque text-destaque-contraste shadow-cartao">
        <IconeSino tamanho="size-5" />
      </span>
      <div className="min-w-0 flex-1">
        <h2 id="convite-notificacoes-titulo" className="font-semibold">
          Receba as melhores oportunidades no celular
        </h2>
        <p className="mt-0.5 text-sm leading-relaxed text-texto">
          Leva um minuto: instalar o app, permitir as notificações e liberar a bateria.
        </p>
      </div>
      <Link
        href="/configuracoes#notificacoes"
        className="inline-flex h-11 shrink-0 items-center justify-center rounded-xl bg-destaque px-4 text-sm font-semibold text-destaque-contraste shadow-cartao transition-[background-color,box-shadow] hover:bg-destaque-hover hover:shadow-cartao-elevado"
      >
        Configurar agora
      </Link>
      <button
        type="button"
        onClick={dispensar}
        aria-label="Dispensar convite"
        className="absolute right-2 top-2 grid size-11 place-items-center rounded-xl text-texto-suave transition-colors hover:bg-superficie hover:text-texto"
      >
        <IconeFechar tamanho="size-5" />
      </button>
    </section>
  );
}
