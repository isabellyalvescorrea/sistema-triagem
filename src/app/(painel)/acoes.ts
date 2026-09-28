"use server";

import { redirect } from "next/navigation";
import { ROTA_ENTRAR } from "@/seguranca/rotas";
import { encerrarSessao } from "@/seguranca/servidor";

export async function sair(): Promise<void> {
  await encerrarSessao();
  redirect(ROTA_ENTRAR);
}
