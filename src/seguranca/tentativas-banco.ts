import { z } from "zod";
import { ErroBanco, type ClienteBanco } from "@/core/db/cliente";
import type { EstadoTentativas, RepositorioTentativas } from "./tentativas";

/** Tentativas de acesso na tabela `tentativas_acesso` (CLAUDE.md, seção 11). */

const linhaSchema = z.object({
  tentativas: z.number().int().nonnegative(),
  bloqueado_ate: z.string().nullable(),
  ultima_falha_em: z.string(),
});

export type LinhaTentativas = z.infer<typeof linhaSchema>;

export function linhaParaEstado(linha: unknown): EstadoTentativas {
  const { tentativas, bloqueado_ate, ultima_falha_em } = linhaSchema.parse(linha);
  return {
    tentativas,
    bloqueadoAte: bloqueado_ate ? new Date(bloqueado_ate) : null,
    ultimaFalhaEm: new Date(ultima_falha_em),
  };
}

export function estadoParaLinha(ipHash: string, estado: EstadoTentativas) {
  return {
    ip_hash: ipHash,
    tentativas: estado.tentativas,
    bloqueado_ate: estado.bloqueadoAte?.toISOString() ?? null,
    ultima_falha_em: estado.ultimaFalhaEm.toISOString(),
  };
}

export function criarRepositorioTentativasNoBanco(db: ClienteBanco): RepositorioTentativas {
  return {
    async obter(ipHash) {
      const { data, error } = await db
        .from("tentativas_acesso")
        .select("tentativas, bloqueado_ate, ultima_falha_em")
        .eq("ip_hash", ipHash)
        .maybeSingle();
      if (error) throw new ErroBanco("ler tentativas de acesso", error);
      return data ? linhaParaEstado(data) : null;
    },

    async salvar(ipHash, estado) {
      const { error } = await db.from("tentativas_acesso").upsert(estadoParaLinha(ipHash, estado));
      if (error) throw new ErroBanco("salvar tentativas de acesso", error);
    },

    async limpar(ipHash) {
      const { error } = await db.from("tentativas_acesso").delete().eq("ip_hash", ipHash);
      if (error) throw new ErroBanco("limpar tentativas de acesso", error);
    },
  };
}
