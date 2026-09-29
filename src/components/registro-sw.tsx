"use client";

import { useEffect } from "react";
import { escutarInstalacao, registrarServiceWorker } from "./push-navegador";

/** Registra o service worker (push e clique na notificação) e guarda o pedido de instalação do app. */
export function RegistroServiceWorker() {
  useEffect(() => {
    const pararDeEscutar = escutarInstalacao();
    registrarServiceWorker().catch((erro: unknown) => {
      console.error("Não foi possível registrar o service worker:", erro);
    });
    return pararDeEscutar;
  }, []);
  return null;
}
