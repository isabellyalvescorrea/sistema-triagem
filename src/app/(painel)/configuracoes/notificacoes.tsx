"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { IconeBateria, IconeCelular, IconeCheck, IconeSino } from "@/components/icones";
import {
  EVENTO_INSTALACAO_MUDOU,
  ErroPermissao,
  cancelarInscricao,
  ehIosNoNavegador,
  estaInstalado,
  inscrever,
  instalarApp,
  podeInstalar,
  sincronizarInscricao,
  suportaPush,
} from "@/components/push-navegador";

/**
 * Notificações no celular (CLAUDE.md, seção 10): guia de primeiro acesso em 3 passos para
 * Android/Samsung, ativação/desativação neste aparelho e "Enviar notificação de teste".
 */

type EstadoPush = "carregando" | "sem_suporte" | "ios_instalar" | "sem_chave" | "bloqueada" | "inativa" | "ativa";
type Mensagem = { tipo: "ok" | "erro"; texto: string } | null;

const classeBotaoPrincipal =
  "inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-destaque px-4 text-sm font-semibold text-destaque-contraste shadow-cartao transition-[background-color,box-shadow] hover:bg-destaque-hover hover:shadow-cartao-elevado disabled:cursor-not-allowed disabled:opacity-60";
const classeBotaoSecundario =
  "inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-borda-controle bg-superficie px-4 text-sm font-medium text-texto transition-colors hover:bg-superficie-sutil disabled:cursor-not-allowed disabled:opacity-60";

async function lerEstado(chavePublica: string | null): Promise<EstadoPush> {
  if (ehIosNoNavegador()) return "ios_instalar";
  if (!suportaPush()) return "sem_suporte";
  if (!chavePublica) return "sem_chave";
  if (Notification.permission === "denied") return "bloqueada";
  try {
    return (await sincronizarInscricao(chavePublica)) ? "ativa" : "inativa";
  } catch {
    return "inativa";
  }
}

export function PainelNotificacoes({ chavePublica, aparelhos }: { chavePublica: string | null; aparelhos: number }) {
  const router = useRouter();
  const [estado, setEstado] = useState<EstadoPush>("carregando");
  const [instalado, setInstalado] = useState(false);
  const [instalavel, setInstalavel] = useState(false);
  const [ocupado, setOcupado] = useState<"ativar" | "desativar" | "testar" | "instalar" | null>(null);
  const [mensagem, setMensagem] = useState<Mensagem>(null);

  const atualizarInstalacao = useCallback(() => {
    setInstalado(estaInstalado());
    setInstalavel(podeInstalar());
  }, []);

  useEffect(() => {
    let ativo = true;
    lerEstado(chavePublica).then((novo) => {
      if (!ativo) return;
      setEstado(novo);
      atualizarInstalacao();
    });
    window.addEventListener(EVENTO_INSTALACAO_MUDOU, atualizarInstalacao);
    return () => {
      ativo = false;
      window.removeEventListener(EVENTO_INSTALACAO_MUDOU, atualizarInstalacao);
    };
  }, [chavePublica, atualizarInstalacao]);

  async function ativar() {
    if (!chavePublica) return;
    setOcupado("ativar");
    setMensagem(null);
    try {
      await inscrever(chavePublica);
      setEstado("ativa");
      setMensagem({ tipo: "ok", texto: "Notificações ativadas neste aparelho. Envie um teste para conferir." });
      router.refresh();
    } catch (erro) {
      if (erro instanceof ErroPermissao && erro.permissao === "denied") setEstado("bloqueada");
      setMensagem({ tipo: "erro", texto: erro instanceof Error ? erro.message : "Não foi possível ativar." });
    } finally {
      setOcupado(null);
    }
  }

  async function desativar() {
    setOcupado("desativar");
    setMensagem(null);
    try {
      await cancelarInscricao();
      setEstado("inativa");
      setMensagem({ tipo: "ok", texto: "Este aparelho não recebe mais notificações." });
      router.refresh();
    } catch (erro) {
      setMensagem({ tipo: "erro", texto: erro instanceof Error ? erro.message : "Não foi possível desativar." });
    } finally {
      setOcupado(null);
    }
  }

  async function testar() {
    setOcupado("testar");
    setMensagem(null);
    try {
      const resposta = await fetch("/api/push/teste", { method: "POST" });
      const dados = (await resposta.json().catch(() => ({}))) as { mensagem?: string; entregues?: number };
      if (!resposta.ok) throw new Error(dados.mensagem ?? `Falha ao enviar (HTTP ${resposta.status}).`);
      const entregues = dados.entregues ?? 0;
      setMensagem({
        tipo: "ok",
        texto: `Enviada para ${entregues} ${entregues === 1 ? "aparelho" : "aparelhos"}. Deve chegar em alguns segundos.`,
      });
    } catch (erro) {
      setMensagem({ tipo: "erro", texto: erro instanceof Error ? erro.message : "Não foi possível enviar o teste." });
    } finally {
      setOcupado(null);
    }
  }

  async function instalar() {
    setOcupado("instalar");
    try {
      await instalarApp();
    } finally {
      atualizarInstalacao();
      setOcupado(null);
    }
  }

  const ativa = estado === "ativa";

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-3 rounded-xl border border-borda bg-superficie-sutil px-4 py-3">
        <span
          className={`grid size-10 shrink-0 place-items-center rounded-full ${ativa ? "bg-nota-alta-fundo text-nota-alta" : "bg-superficie text-texto-suave"}`}
        >
          <IconeSino tamanho="size-5" />
        </span>
        <div className="min-w-0" aria-live="polite">
          <p className="font-medium">
            {estado === "carregando" ? "Verificando este aparelho…" : ativa ? "Ativas neste aparelho" : "Desativadas neste aparelho"}
          </p>
          <p className="text-sm text-texto-suave">
            {aparelhos === 0
              ? "Nenhum aparelho recebe notificações ainda."
              : `${aparelhos} ${aparelhos === 1 ? "aparelho recebe" : "aparelhos recebem"} notificações.`}
          </p>
        </div>
      </div>

      <div>
        <h3 className="text-sm font-semibold">Primeiro acesso no Android/Samsung</h3>
        <p className="mt-0.5 text-sm text-texto-suave">Três passos, uma vez só, para as notificações chegarem como as do WhatsApp.</p>
      </div>

      <ol className="space-y-3">
        <Passo
          numero={1}
          titulo="Instale o app"
          icone={<IconeCelular tamanho="size-4" />}
          feito={instalado}
        >
          {instalado ? (
            <p>Pronto: você está usando o app instalado.</p>
          ) : instalavel ? (
            <>
              <p>Ele ganha um ícone na tela inicial e abre em tela cheia, sem a barra do navegador.</p>
              <button type="button" onClick={instalar} disabled={ocupado !== null} className={`${classeBotaoPrincipal} mt-3`}>
                {ocupado === "instalar" ? "Abrindo…" : "Instalar app"}
              </button>
            </>
          ) : estado === "ios_instalar" ? (
            <p>
              No Safari, toque em:
              <Caminho itens={["Compartilhar", "Adicionar à Tela de Início"]} />
              Depois, abra o Radar pelo ícone criado.
            </p>
          ) : (
            <ul className="space-y-2">
              <li>
                <span className="font-medium text-texto">Samsung Internet:</span>
                <Caminho itens={["☰ Menu", "Adicionar página a", "Tela inicial"]} />
              </li>
              <li>
                <span className="font-medium text-texto">Chrome:</span>
                <Caminho itens={["⋮ Menu", "Instalar app"]} />
                (em algumas versões, “Adicionar à tela inicial”)
              </li>
            </ul>
          )}
        </Passo>

        <Passo numero={2} titulo="Permita as notificações" icone={<IconeSino tamanho="size-4" />} feito={ativa}>
          <PassoPermissao estado={estado} ocupado={ocupado} ativar={ativar} desativar={desativar} />
        </Passo>

        <Passo numero={3} titulo="Libere a bateria" icone={<IconeBateria tamanho="size-4" />} feito={false}>
          <p>
            Sem isso, a Samsung segura as notificações com o app fechado. Nas configurações do celular, abra:
            <Caminho itens={["Configurações", "Aplicativos", "Radar de Freelas", "Bateria"]} />
            e marque <span className="font-semibold text-texto">“Sem restrições”</span>.
          </p>
        </Passo>
      </ol>

      <div className="flex flex-col gap-3 border-t border-borda pt-5 sm:flex-row sm:items-center">
        <button
          type="button"
          onClick={testar}
          disabled={!ativa || ocupado !== null}
          aria-busy={ocupado === "testar"}
          className={classeBotaoPrincipal}
        >
          <IconeSino tamanho="size-4" />
          {ocupado === "testar" ? "Enviando…" : "Enviar notificação de teste"}
        </button>
        {!ativa && estado !== "carregando" && (
          <p className="text-sm text-texto-suave">Ative as notificações (passo 2) para enviar o teste.</p>
        )}
      </div>

      <p aria-live="polite" className="text-sm empty:hidden">
        {mensagem && <span className={mensagem.tipo === "erro" ? "text-nota-baixa" : "text-nota-alta"}>{mensagem.texto}</span>}
      </p>
    </div>
  );
}

function PassoPermissao({
  estado,
  ocupado,
  ativar,
  desativar,
}: {
  estado: EstadoPush;
  ocupado: string | null;
  ativar: () => void;
  desativar: () => void;
}) {
  switch (estado) {
    case "carregando":
      return <p>Verificando…</p>;
    case "ativa":
      return (
        <>
          <p>As oportunidades com nota alta chegam neste aparelho.</p>
          <button type="button" onClick={desativar} disabled={ocupado !== null} className={`${classeBotaoSecundario} mt-3`}>
            {ocupado === "desativar" ? "Desativando…" : "Desativar neste aparelho"}
          </button>
        </>
      );
    case "inativa":
      return (
        <>
          <p>O navegador vai perguntar se o Radar pode enviar notificações: toque em “Permitir”.</p>
          <button type="button" onClick={ativar} disabled={ocupado !== null} aria-busy={ocupado === "ativar"} className={`${classeBotaoPrincipal} mt-3`}>
            {ocupado === "ativar" ? "Ativando…" : "Ativar notificações"}
          </button>
        </>
      );
    case "bloqueada":
      return (
        <p className="text-nota-media">
          As notificações foram bloqueadas. No navegador, toque no ícone ao lado do endereço:
          <Caminho itens={["Permissões", "Notificações", "Permitir"]} />
          No app instalado, abra:
          <Caminho itens={["Configurações", "Aplicativos", "Radar de Freelas", "Notificações"]} />
          Depois, recarregue esta página.
        </p>
      );
    case "sem_chave":
      return (
        <p className="text-nota-media">
          O servidor ainda não tem as chaves VAPID. Defina VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY e VAPID_SUBJECT na Vercel.
        </p>
      );
    case "ios_instalar":
      return <p>No iPhone, as notificações só funcionam com o app instalado (passo 1), no iOS 16.4 ou mais novo.</p>;
    case "sem_suporte":
      return <p className="text-nota-media">Este navegador não recebe notificações. Use o Chrome ou o Samsung Internet no Android.</p>;
  }
}

function Passo({
  numero,
  titulo,
  icone,
  feito,
  children,
}: {
  numero: number;
  titulo: string;
  icone: React.ReactNode;
  feito: boolean;
  children: React.ReactNode;
}) {
  return (
    <li className="flex gap-3 rounded-xl border border-borda p-4 sm:gap-4">
      <span
        aria-hidden="true"
        className={`grid size-8 shrink-0 place-items-center rounded-full text-sm font-semibold tabular-nums ${
          feito ? "bg-nota-alta-fundo text-nota-alta" : "border border-borda-controle text-texto-suave"
        }`}
      >
        {feito ? <IconeCheck tamanho="size-4" /> : numero}
      </span>
      <div className="min-w-0 flex-1">
        <h4 className="flex items-center gap-2 font-medium">
          <span className="sr-only">Passo {numero}: </span>
          {titulo}
          <span className="text-texto-suave">{icone}</span>
          {feito && <span className="sr-only">(concluído)</span>}
        </h4>
        <div className="mt-1 text-sm leading-relaxed text-texto-suave">{children}</div>
      </div>
    </li>
  );
}

/** "Configurações → Aplicativos → …" em linha própria, quebrando só entre os itens (nunca estoura em 320px). */
function Caminho({ itens }: { itens: string[] }) {
  return (
    <span className="my-1.5 flex flex-wrap items-center gap-x-1 gap-y-1.5">
      {itens.map((item, i) => (
        <span key={item} className="inline-flex items-center gap-1">
          {i > 0 && <span aria-hidden="true" className="text-texto-suave">→</span>}
          {i > 0 && <span className="sr-only"> depois </span>}
          <span className="rounded-md bg-superficie-sutil px-1.5 py-0.5 font-medium text-texto">{item}</span>
        </span>
      ))}
    </span>
  );
}
