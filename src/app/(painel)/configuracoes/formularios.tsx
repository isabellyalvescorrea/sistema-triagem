"use client";

import { useActionState, useId } from "react";
import { DIAS_SEMANA, type Configuracoes } from "@/core/config";
import type { CasePortfolio } from "@/core/db/portfolio";
import { salvarAjustes, salvarCase, type ResultadoAcao } from "../acoes";

const NOMES_DIAS: Record<(typeof DIAS_SEMANA)[number], string> = {
  dom: "Dom",
  seg: "Seg",
  ter: "Ter",
  qua: "Qua",
  qui: "Qui",
  sex: "Sex",
  sab: "Sáb",
};

const classeCampo =
  "h-11 w-full rounded-xl border border-borda-controle bg-superficie px-3.5 text-sm text-texto transition-[border-color,box-shadow] hover:border-texto-suave focus:border-destaque focus:outline-none focus:ring-4 focus:ring-destaque/20 aria-invalid:border-nota-baixa";

function Campo({
  nome,
  rotulo,
  ajuda,
  erro,
  children,
}: {
  nome: string;
  rotulo: string;
  ajuda?: string;
  erro?: string;
  children: (props: { id: string; "aria-invalid"?: boolean; "aria-describedby"?: string }) => React.ReactNode;
}) {
  const id = useId();
  const idAjuda = `${id}-ajuda`;
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium">
        {rotulo}
      </label>
      {children({ id, "aria-invalid": erro ? true : undefined, "aria-describedby": ajuda || erro ? idAjuda : undefined })}
      {(erro || ajuda) && (
        <p id={idAjuda} className={`text-xs ${erro ? "text-nota-baixa" : "text-texto-suave"}`} data-campo={nome}>
          {erro ?? ajuda}
        </p>
      )}
    </div>
  );
}

function Rodape({ estado, pendente, rotulo }: { estado: ResultadoAcao | null; pendente: boolean; rotulo: string }) {
  return (
    <div className="flex flex-col gap-2 border-t border-borda pt-4 sm:flex-row sm:items-center sm:justify-between">
      <p aria-live="polite" className={`text-sm ${estado && !estado.ok ? "text-nota-baixa" : "text-nota-alta"}`}>
        {estado?.mensagem}
      </p>
      <button
        type="submit"
        disabled={pendente}
        aria-busy={pendente}
        className="inline-flex h-11 items-center justify-center rounded-xl bg-destaque px-5 text-sm font-semibold text-destaque-contraste shadow-cartao transition-[background-color,box-shadow] hover:bg-destaque-hover hover:shadow-cartao-elevado disabled:cursor-not-allowed disabled:opacity-60"
      >
        {pendente ? "Salvando…" : rotulo}
      </button>
    </div>
  );
}

export function FormularioAjustes({ config }: { config: Configuracoes }) {
  const [estado, acao, pendente] = useActionState(salvarAjustes, null);
  const erro = (campo: string) => (estado && !estado.ok ? estado.campos?.[campo] : undefined);

  const numero = (nome: keyof Configuracoes, rotulo: string, ajuda: string, extra: { min: number; max?: number; passo?: number }) => (
    <Campo nome={nome} rotulo={rotulo} ajuda={ajuda} erro={erro(nome)}>
      {(props) => (
        <input
          {...props}
          name={nome}
          type="number"
          inputMode="numeric"
          min={extra.min}
          max={extra.max}
          step={extra.passo ?? 1}
          defaultValue={String(config[nome])}
          required
          className={classeCampo}
        />
      )}
    </Campo>
  );

  return (
    <form action={acao} className="space-y-5" noValidate>
      <fieldset>
        <legend className="text-sm font-medium">Dias de varredura</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {DIAS_SEMANA.map((dia) => (
            <label key={dia} className="relative">
              <input
                type="checkbox"
                name={`dia-${dia}`}
                defaultChecked={config.diasVarredura.includes(dia)}
                className="peer absolute inset-0 cursor-pointer opacity-0"
              />
              <span className="inline-flex h-11 min-w-14 items-center justify-center rounded-full border border-borda-controle px-3 text-sm font-medium text-texto-suave transition-colors peer-checked:border-destaque peer-checked:bg-destaque peer-checked:text-destaque-contraste peer-focus-visible:ring-4 peer-focus-visible:ring-destaque/30">
                {NOMES_DIAS[dia]}
              </span>
            </label>
          ))}
        </div>
        {erro("diasVarredura") && <p className="mt-1.5 text-xs text-nota-baixa">{erro("diasVarredura")}</p>}
      </fieldset>

      <div className="grid grid-cols-2 gap-3">
        <Campo nome="inicio" rotulo="Começa às" erro={erro("janelaHoraria.inicio")}>
          {(props) => <input {...props} name="inicio" type="time" defaultValue={config.janelaHoraria.inicio} required className={classeCampo} />}
        </Campo>
        <Campo nome="fim" rotulo="Termina às" erro={erro("janelaHoraria.fim")}>
          {(props) => <input {...props} name="fim" type="time" defaultValue={config.janelaHoraria.fim} required className={classeCampo} />}
        </Campo>
      </div>
      <p className="-mt-3 text-xs text-texto-suave">
        Horário de São Paulo. O agendamento do GitHub roda de hora em hora nesta janela; fora dela, só a varredura manual.
      </p>

      <div className="grid gap-4 sm:grid-cols-2">
        {numero("idadeMaxHoras", "Idade máxima (horas)", "Projetos mais antigos são ignorados.", { min: 1, max: 168 })}
        {numero("maxPropostas", "Máximo de propostas", "Acima disso, o projeto é ignorado.", { min: 0, max: 500 })}
        {numero("notaMinimaNotificacao", "Nota mínima para avisar", "Só oportunidades “encaixa” com essa nota ou mais notificam.", { min: 0, max: 100 })}
        {numero("orcamentoReferencia", "Orçamento de referência (R$)", "Abaixo disso a IA reduz a nota e alerta.", { min: 0, passo: 10 })}
        {numero("limiteDiarioIA", "Limite diário de IA", "Requisições por dia. Use até 80% da cota do seu modelo.", { min: 1 })}
        {numero("tamanhoLote", "Projetos por requisição", "De 1 a 25 (recomendado: 20).", { min: 1, max: 25 })}
        {numero("cooldownManualMin", "Intervalo da varredura manual (min)", "Tempo mínimo entre varreduras manuais.", { min: 0, max: 240 })}
      </div>

      <Rodape estado={estado} pendente={pendente} rotulo="Salvar configurações" />
    </form>
  );
}

export function FormularioCase({ caso }: { caso: CasePortfolio | null }) {
  const [estado, acao, pendente] = useActionState(salvarCase, null);
  const erro = (campo: string) => (estado && !estado.ok ? estado.campos?.[campo] : undefined);
  const texto = (nome: keyof CasePortfolio, rotulo: string, ajuda?: string, extra: { tipo?: string; somenteLeitura?: boolean } = {}) => (
    <Campo nome={nome} rotulo={rotulo} ajuda={ajuda} erro={erro(nome)}>
      {(props) => (
        <input
          {...props}
          name={nome}
          type={extra.tipo ?? "text"}
          readOnly={extra.somenteLeitura}
          defaultValue={caso ? String(caso[nome]) : ""}
          required
          className={`${classeCampo} ${extra.somenteLeitura ? "bg-superficie-sutil text-texto-suave" : ""}`}
        />
      )}
    </Campo>
  );

  return (
    <form action={acao} className="space-y-4" noValidate>
      <input type="hidden" name="slugOriginal" value={caso?.slug ?? ""} />
      <div className="grid gap-4 sm:grid-cols-2">
        {texto("nome", "Nome do projeto")}
        {texto("slug", "Identificador", caso ? "Não muda depois de criado." : "Letras minúsculas e hífens, ex.: clinica-sorriso.", {
          somenteLeitura: Boolean(caso),
        })}
        {texto("url", "Link do case", "Endereço público, começando com https://", { tipo: "url" })}
        {texto("nicho", "Nicho", "Ex.: Saúde / profissionais liberais")}
        {texto("tipo", "Tipo de página", "Ex.: Landing page de captação")}
        <Campo nome="complexidade" rotulo="Complexidade" erro={erro("complexidade")}>
          {(props) => (
            <select {...props} name="complexidade" defaultValue={caso?.complexidade ?? "media"} className={classeCampo}>
              <option value="simples">Simples</option>
              <option value="media">Média</option>
              <option value="media_alta">Média-alta</option>
              <option value="alta">Alta</option>
            </select>
          )}
        </Campo>
      </div>
      <Campo nome="destaques" rotulo="Destaques" ajuda="Um por linha. A IA usa para escolher o case e citá-lo na proposta." erro={erro("destaques")}>
        {(props) => (
          <textarea
            {...props}
            name="destaques"
            rows={4}
            defaultValue={caso?.destaques.join("\n") ?? ""}
            className={`${classeCampo} h-auto py-2.5 leading-relaxed`}
          />
        )}
      </Campo>
      <label className="flex min-h-11 items-center gap-3 text-sm">
        <input type="checkbox" name="ativo" defaultChecked={caso?.ativo ?? true} className="size-5 accent-destaque" />
        Ativo (pode ser sugerido pela IA)
      </label>
      <Rodape estado={estado} pendente={pendente} rotulo={caso ? "Salvar case" : "Adicionar case"} />
    </form>
  );
}
