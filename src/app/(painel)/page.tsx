import { IconeRadar } from "@/components/icone-radar";
import { modalidades } from "@/modalidades";
import { sair } from "./acoes";

/**
 * Página provisória: confirma que o sistema está no ar e mostra o andamento da construção.
 * Na fase 7 ela vira o Painel geral (CLAUDE.md, seção 12).
 */

type EstadoFase = "concluida" | "proxima" | "pendente";

const fases: { numero: number; titulo: string; estado: EstadoFase }[] = [
  { numero: 1, titulo: "Fundação", estado: "concluida" },
  { numero: 2, titulo: "Segurança e PIN", estado: "concluida" },
  { numero: 3, titulo: "Banco de dados", estado: "concluida" },
  { numero: 4, titulo: "Investigação do 99Freelas", estado: "concluida" },
  { numero: 5, titulo: "Adapter 99Freelas e pipeline", estado: "concluida" },
  { numero: 6, titulo: "Triagem com IA", estado: "concluida" },
  { numero: 7, titulo: "Painel", estado: "proxima" },
  { numero: 8, titulo: "PWA e notificações", estado: "pendente" },
  { numero: 9, titulo: "Varredura agendada", estado: "pendente" },
  { numero: 10, titulo: "Adapter Workana", estado: "pendente" },
  { numero: 11, titulo: "Novas fontes (GetNinjas, Trampos.co, BRFreelas)", estado: "pendente" },
  { numero: 12, titulo: "Saúde e aprendizado", estado: "pendente" },
];

const rotuloEstado: Record<EstadoFase, string> = {
  concluida: "Concluída",
  proxima: "Próxima",
  pendente: "Pendente",
};

const estiloEstado: Record<EstadoFase, string> = {
  concluida: "bg-nota-alta-fundo text-nota-alta",
  proxima: "bg-destaque-sutil text-destaque",
  pendente: "bg-superficie-sutil text-texto-suave",
};

function IconeEstado({ estado }: { estado: EstadoFase }) {
  if (estado === "concluida") {
    return (
      <svg viewBox="0 0 20 20" aria-hidden="true" className="size-4" fill="currentColor">
        <path fillRule="evenodd" d="M16.7 5.3a1 1 0 0 1 0 1.4l-8 8a1 1 0 0 1-1.4 0l-4-4a1 1 0 1 1 1.4-1.4L8 12.58l7.3-7.3a1 1 0 0 1 1.4 0Z" clipRule="evenodd" />
      </svg>
    );
  }
  return <span aria-hidden="true" className={`size-2 rounded-full ${estado === "proxima" ? "bg-destaque" : "bg-borda"}`} />;
}

export default function PaginaInicial() {
  const concluidas = fases.filter((fase) => fase.estado === "concluida").length;
  const progresso = Math.round((concluidas / fases.length) * 100);

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-4 pb-[max(2rem,env(safe-area-inset-bottom))] pt-[max(1.5rem,env(safe-area-inset-top))] sm:px-6 sm:pt-10">
      <header className="flex items-center gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-destaque text-destaque-contraste shadow-cartao">
          <IconeRadar />
        </span>
        <div className="min-w-0 flex-1">
          <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">Radar de Freelas</h1>
          <p className="text-sm text-texto-suave">Triagem de oportunidades que valem uma proposta</p>
        </div>
        <form action={sair} className="shrink-0">
          <button
            type="submit"
            className="inline-flex h-11 items-center gap-2 rounded-xl border border-borda bg-superficie px-3.5 text-sm font-medium text-texto-suave shadow-cartao transition-colors duration-150 hover:bg-superficie-sutil hover:text-texto"
          >
            <svg viewBox="0 0 20 20" aria-hidden="true" className="size-4" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
              <path d="M8 17H4.5A1.5 1.5 0 0 1 3 15.5v-11A1.5 1.5 0 0 1 4.5 3H8" />
              <path d="m13 14 4-4-4-4" />
              <path d="M17 10H8" />
            </svg>
            <span className="sr-only sm:not-sr-only">Sair</span>
          </button>
        </form>
      </header>

      <section aria-labelledby="titulo-status" className="rounded-2xl border border-borda bg-superficie p-5 shadow-cartao sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 id="titulo-status" className="text-base font-semibold sm:text-lg">Banco estruturado</h2>
            <p className="mt-1 text-sm leading-relaxed text-texto-suave">
              Painel protegido por PIN e banco pronto, com acesso só pelo servidor. As telas do painel entram na fase 7.
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-nota-alta-fundo px-3 py-1 text-xs font-medium text-nota-alta">
            <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
            No ar
          </span>
        </div>

        <div className="mt-5">
          <div className="flex items-baseline justify-between text-sm">
            <span className="font-medium">Construção</span>
            <span className="tabular-nums text-texto-suave">
              {concluidas} de {fases.length} fases
            </span>
          </div>
          <div
            role="progressbar"
            aria-label="Progresso da construção"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={progresso}
            className="mt-2 h-2 overflow-hidden rounded-full bg-superficie-sutil"
          >
            <div className="h-full rounded-full bg-destaque transition-[width] duration-500 ease-out" style={{ width: `${progresso}%` }} />
          </div>
        </div>
      </section>

      <section aria-labelledby="titulo-fases" className="rounded-2xl border border-borda bg-superficie shadow-cartao">
        <h2 id="titulo-fases" className="px-5 pt-5 text-base font-semibold sm:px-6">
          Fases
        </h2>
        <ol className="mt-3 divide-y divide-borda">
          {fases.map((fase) => (
            <li key={fase.numero} className="flex min-h-14 items-center gap-3 px-5 py-3 sm:px-6">
              <span className="w-6 shrink-0 text-right text-sm tabular-nums text-texto-suave">{fase.numero}</span>
              <span className={`min-w-0 flex-1 text-sm ${fase.estado === "pendente" ? "text-texto-suave" : "font-medium"}`}>
                {fase.titulo}
              </span>
              <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${estiloEstado[fase.estado]}`}>
                <IconeEstado estado={fase.estado} />
                {rotuloEstado[fase.estado]}
              </span>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="titulo-modalidades" className="rounded-2xl border border-borda bg-superficie p-5 shadow-cartao sm:p-6">
        <h2 id="titulo-modalidades" className="text-base font-semibold">
          Modalidades registradas
        </h2>
        <ul className="mt-3 grid gap-3 sm:grid-cols-2">
          {modalidades.map((modalidade) => (
            <li key={modalidade.id} className="rounded-xl border border-borda bg-superficie-sutil p-4">
              <p className="font-medium">{modalidade.nome}</p>
              <p className="mt-1 text-sm text-texto-suave">{modalidade.descricao}</p>
              <p className="mt-3 text-xs text-texto-suave">
                {modalidade.fontes.length === 0
                  ? "Nenhuma fonte ativa ainda"
                  : `${modalidade.fontes.length} ${modalidade.fontes.length === 1 ? "fonte ativa" : "fontes ativas"}`}
              </p>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
