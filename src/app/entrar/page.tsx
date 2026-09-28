import type { Metadata } from "next";
import { IconeRadar } from "@/components/icone-radar";
import { lerAmbienteSeguranca } from "@/seguranca/ambiente";
import { destinoSeguro } from "@/seguranca/rotas";
import { MAX_TENTATIVAS } from "@/seguranca/tentativas";
import { FormularioPin } from "./formulario-pin";

export const metadata: Metadata = {
  title: "Entrar",
};

function AvisoConfiguracao({ faltando, producao }: { faltando: string[]; producao: boolean }) {
  return (
    <div role="status" className="rounded-xl border border-nota-media/30 bg-nota-media-fundo p-4 text-sm text-nota-media">
      <p className="font-semibold">Acesso ainda não configurado</p>
      {producao ? (
        <p className="mt-1">Defina as variáveis de ambiente de segurança na Vercel e faça um novo deploy.</p>
      ) : (
        <>
          <p className="mt-1">Preencha no <code className="font-mono">.env.local</code> e reinicie o servidor:</p>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            {faltando.map((item) => (
              <li key={item}>
                <code className="font-mono">{item}</code>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

export default async function PaginaEntrar({ searchParams }: PageProps<"/entrar">) {
  const { de } = await searchParams;
  const destino = destinoSeguro(typeof de === "string" ? de : null);
  const ambiente = lerAmbienteSeguranca();

  return (
    <main className="flex flex-1 items-center justify-center px-4 py-[max(2.5rem,env(safe-area-inset-top))] sm:px-6">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex flex-col items-center text-center">
          <span className="grid size-14 place-items-center rounded-2xl bg-destaque text-destaque-contraste shadow-cartao-elevado">
            <IconeRadar className="size-7" />
          </span>
          <h1 className="mt-5 text-2xl font-semibold tracking-tight">Radar de Freelas</h1>
          <p className="mt-1.5 text-sm text-texto-suave">Digite seu PIN para abrir o painel.</p>
        </div>

        <section aria-label="Acesso ao painel" className="rounded-2xl border border-borda bg-superficie p-5 shadow-cartao sm:p-6">
          {ambiente.configurado ? (
            <FormularioPin destino={destino} />
          ) : (
            <AvisoConfiguracao faltando={ambiente.faltando} producao={ambiente.producao} />
          )}
        </section>

        <p className="mt-6 text-center text-xs leading-relaxed text-texto-suave">
          Por segurança, após {MAX_TENTATIVAS} tentativas erradas o acesso fica bloqueado por 15 minutos.
        </p>
      </div>
    </main>
  );
}
