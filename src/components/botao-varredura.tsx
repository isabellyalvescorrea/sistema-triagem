"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { IconeAtualizar } from "./icones";

export type EstadoBotaoJson =
  | { estado: "disponivel" }
  | { estado: "em_andamento"; desde: string }
  | { estado: "espera"; disponivelEm: string };

export interface UltimaVarreduraJson {
  id: string;
  status: "em_andamento" | "concluida" | "falhou" | "fora_da_janela";
  inicio: string;
  novas: number;
  analisadas: number;
  erro: string | null;
}

type Fase =
  | { tipo: "ocioso" }
  | { tipo: "disparando" }
  | { tipo: "aguardando_inicio"; disparadaEm: number }
  | { tipo: "em_andamento" }
  | { tipo: "espera"; ate: number }
  | { tipo: "concluida"; novas: number; analisadas: number; falhou: boolean }
  | { tipo: "erro"; mensagem: string };

const INTERVALO_CONSULTA_MS = 5000;
/** O Actions costuma levar até 1 minuto para começar depois do disparo. */
const ESPERA_MAXIMA_INICIO_MS = 3 * 60_000;

function faseInicial(botao: EstadoBotaoJson): Fase {
  if (botao.estado === "em_andamento") return { tipo: "em_andamento" };
  if (botao.estado === "espera") return { tipo: "espera", ate: new Date(botao.disponivelEm).getTime() };
  return { tipo: "ocioso" };
}

function formatarContagem(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

export function BotaoVarredura({ inicial }: { inicial: EstadoBotaoJson }) {
  const router = useRouter();
  const [fase, setFase] = useState<Fase>(() => faseInicial(inicial));
  const [agora, setAgora] = useState<number | null>(null);
  const ultimoIdConhecido = useRef<string | null>(null);

  const consultar = useCallback(async () => {
    const resposta = await fetch("/api/varredura", { cache: "no-store" });
    if (!resposta.ok) return;
    const dados = (await resposta.json()) as { botao: EstadoBotaoJson; ultima: UltimaVarreduraJson | null };

    setFase((atual) => {
      const ultima = dados.ultima;
      if (atual.tipo === "aguardando_inicio") {
        const comecouDepois = ultima && new Date(ultima.inicio).getTime() >= atual.disparadaEm - 60_000;
        if (!comecouDepois) {
          return Date.now() - atual.disparadaEm > ESPERA_MAXIMA_INICIO_MS
            ? { tipo: "erro", mensagem: "A varredura ainda não começou. Confira o GitHub Actions." }
            : atual;
        }
      }
      if (atual.tipo === "aguardando_inicio" || atual.tipo === "em_andamento") {
        if (!ultima || ultima.status === "em_andamento") return { tipo: "em_andamento" };
        ultimoIdConhecido.current = ultima.id;
        return { tipo: "concluida", novas: ultima.novas, analisadas: ultima.analisadas, falhou: ultima.status === "falhou" };
      }
      return atual;
    });
  }, []);

  // Consulta o progresso enquanto a varredura não termina.
  useEffect(() => {
    if (fase.tipo !== "aguardando_inicio" && fase.tipo !== "em_andamento") return;
    const intervalo = setInterval(() => void consultar(), INTERVALO_CONSULTA_MS);
    return () => clearInterval(intervalo);
  }, [fase.tipo, consultar]);

  // Ao terminar, atualiza os números da tela.
  useEffect(() => {
    if (fase.tipo === "concluida") router.refresh();
  }, [fase.tipo, router]);

  // Relógio da contagem regressiva do cooldown.
  useEffect(() => {
    if (fase.tipo !== "espera") return;
    const tique = () => setAgora(Date.now());
    const inicial = setTimeout(tique, 0);
    const intervalo = setInterval(tique, 1000);
    return () => {
      clearTimeout(inicial);
      clearInterval(intervalo);
    };
  }, [fase.tipo]);

  const restante = fase.tipo === "espera" && agora !== null ? fase.ate - agora : null;
  const esperaAcabou = restante !== null && restante <= 0;

  async function disparar() {
    setFase({ tipo: "disparando" });
    try {
      const resposta = await fetch("/api/varredura", { method: "POST" });
      const dados = (await resposta.json().catch(() => ({}))) as { mensagem?: string; disponivelEm?: string };
      if (resposta.status === 202) {
        setFase({ tipo: "aguardando_inicio", disparadaEm: Date.now() });
      } else if (resposta.status === 429 && dados.disponivelEm) {
        setFase({ tipo: "espera", ate: new Date(dados.disponivelEm).getTime() });
      } else if (resposta.status === 409) {
        setFase({ tipo: "em_andamento" });
      } else {
        setFase({ tipo: "erro", mensagem: dados.mensagem ?? "Não foi possível iniciar a varredura." });
      }
    } catch {
      setFase({ tipo: "erro", mensagem: "Sem conexão com o servidor. Tente de novo." });
    }
  }

  const ocupado = fase.tipo === "disparando" || fase.tipo === "aguardando_inicio" || fase.tipo === "em_andamento";
  const bloqueado = ocupado || (fase.tipo === "espera" && !esperaAcabou);

  let rotulo = "Fazer varredura";
  if (fase.tipo === "disparando") rotulo = "Iniciando…";
  if (fase.tipo === "aguardando_inicio") rotulo = "Aguardando o Actions…";
  if (fase.tipo === "em_andamento") rotulo = "Varrendo…";
  if (fase.tipo === "espera" && !esperaAcabou) rotulo = restante === null ? "Aguarde…" : `Disponível em ${formatarContagem(restante)}`;

  return (
    <div className="flex w-full flex-col gap-2 sm:w-auto sm:items-end">
      <button
        type="button"
        onClick={disparar}
        disabled={bloqueado}
        aria-busy={ocupado}
        className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-destaque px-5 text-sm font-semibold text-destaque-contraste shadow-cartao transition-[background-color,box-shadow,transform] duration-150 hover:bg-destaque-hover hover:shadow-cartao-elevado active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:bg-destaque disabled:active:scale-100 sm:w-auto"
      >
        <IconeAtualizar className={ocupado ? "animate-spin motion-reduce:animate-none" : ""} />
        <span className="tabular-nums">{rotulo}</span>
      </button>
      <p aria-live="polite" className="text-xs text-texto-suave empty:hidden sm:text-right">
        {fase.tipo === "aguardando_inicio" && "Pedido enviado. O GitHub costuma levar até 1 minuto para começar."}
        {fase.tipo === "em_andamento" && "Coletando e analisando. Leva de 1 a 3 minutos."}
        {fase.tipo === "concluida" &&
          (fase.falhou ? "A varredura terminou com erro. Veja em Fontes." : `Pronto: ${fase.novas} novas, ${fase.analisadas} analisadas.`)}
        {fase.tipo === "erro" && <span className="text-nota-baixa">{fase.mensagem}</span>}
        {fase.tipo === "espera" && !esperaAcabou && "Intervalo mínimo entre varreduras manuais."}
      </p>
    </div>
  );
}
