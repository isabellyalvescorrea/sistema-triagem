import Link from "next/link";

/** Peças de layout reutilizadas pelas telas do painel. */

export function CabecalhoPagina({
  titulo,
  descricao,
  acoes,
}: {
  titulo: string;
  descricao?: string;
  acoes?: React.ReactNode;
}) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <h1 className="text-2xl font-semibold tracking-tight sm:text-[1.7rem]">{titulo}</h1>
        {descricao && <p className="mt-1 text-sm leading-relaxed text-texto-suave">{descricao}</p>}
      </div>
      {acoes && <div className="flex w-full flex-wrap gap-2 sm:w-auto sm:shrink-0">{acoes}</div>}
    </header>
  );
}

export function Secao({
  titulo,
  descricao,
  acoes,
  children,
  id,
}: {
  titulo: string;
  descricao?: string;
  acoes?: React.ReactNode;
  children: React.ReactNode;
  id?: string;
}) {
  const idTitulo = id ? `${id}-titulo` : undefined;
  return (
    <section aria-labelledby={idTitulo} id={id} className="rounded-2xl border border-borda bg-superficie p-4 shadow-cartao sm:p-6">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 id={idTitulo} className="text-base font-semibold">
            {titulo}
          </h2>
          {descricao && <p className="mt-0.5 text-sm text-texto-suave">{descricao}</p>}
        </div>
        {acoes}
      </div>
      {children}
    </section>
  );
}

export function EstadoVazio({
  titulo,
  descricao,
  acao,
  icone,
}: {
  titulo: string;
  descricao: string;
  acao?: { href: string; rotulo: string };
  icone?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center rounded-2xl border border-dashed border-borda px-6 py-12 text-center">
      {icone && <div className="mb-3 grid size-12 place-items-center rounded-2xl bg-superficie-sutil text-texto-suave">{icone}</div>}
      <p className="font-medium">{titulo}</p>
      <p className="mt-1 max-w-sm text-sm leading-relaxed text-texto-suave">{descricao}</p>
      {acao && (
        <Link href={acao.href} className="mt-4 inline-flex h-11 items-center rounded-xl px-4 text-sm font-semibold text-destaque transition-colors hover:bg-destaque-sutil">
          {acao.rotulo}
        </Link>
      )}
    </div>
  );
}

export function Paginacao({
  pagina,
  totalPaginas,
  hrefDaPagina,
}: {
  pagina: number;
  totalPaginas: number;
  hrefDaPagina: (pagina: number) => string;
}) {
  if (totalPaginas <= 1) return null;
  const classe =
    "inline-flex h-11 min-w-11 items-center justify-center rounded-xl border border-borda-controle bg-superficie px-4 text-sm font-medium transition-colors hover:bg-superficie-sutil";
  const desabilitado = "pointer-events-none opacity-40";
  return (
    <nav aria-label="Paginação" className="flex items-center justify-between gap-3">
      <Link
        href={hrefDaPagina(pagina - 1)}
        aria-disabled={pagina <= 1}
        tabIndex={pagina <= 1 ? -1 : undefined}
        className={`${classe} ${pagina <= 1 ? desabilitado : ""}`}
      >
        Anterior
      </Link>
      <span className="text-sm tabular-nums text-texto-suave">
        Página {pagina} de {totalPaginas}
      </span>
      <Link
        href={hrefDaPagina(pagina + 1)}
        aria-disabled={pagina >= totalPaginas}
        tabIndex={pagina >= totalPaginas ? -1 : undefined}
        className={`${classe} ${pagina >= totalPaginas ? desabilitado : ""}`}
      >
        Próxima
      </Link>
    </nav>
  );
}

export function Aviso({ tipo = "info", children }: { tipo?: "info" | "erro" | "atencao"; children: React.ReactNode }) {
  const cores = {
    info: "border-destaque/25 bg-destaque-sutil text-texto",
    erro: "border-nota-baixa/30 bg-nota-baixa-fundo text-nota-baixa",
    atencao: "border-nota-media/30 bg-nota-media-fundo text-nota-media",
  } as const;
  return <div role={tipo === "erro" ? "alert" : "status"} className={`rounded-xl border px-4 py-3 text-sm leading-relaxed ${cores[tipo]}`}>{children}</div>;
}
