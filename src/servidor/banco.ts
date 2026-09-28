import { lerAmbienteBanco, obterClienteBanco, type ClienteBanco } from "@/core/db/cliente";

/** Cliente do banco para as telas; sem configuração, as telas mostram um aviso em vez de quebrar. */
export function bancoDoPainel(): { ok: true; db: ClienteBanco } | { ok: false; faltando: string[] } {
  const ambiente = lerAmbienteBanco();
  if (!ambiente.configurado) return { ok: false, faltando: ambiente.faltando };
  return { ok: true, db: obterClienteBanco() };
}
