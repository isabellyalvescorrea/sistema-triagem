/**
 * Web Push no navegador: registro do service worker e inscrição deste aparelho.
 * Só roda no cliente. O servidor guarda a inscrição via /api/push/inscricao.
 */

export const CAMINHO_SW = "/sw.js";

export function suportaPush(): boolean {
  return typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
}

/** iPhone/iPad só recebe push com o app instalado na Tela de Início (iOS 16.4+). */
export function ehIosNoNavegador(): boolean {
  if (typeof navigator === "undefined") return false;
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  return ios && !estaInstalado();
}

export function estaInstalado(): boolean {
  if (typeof window === "undefined") return false;
  const standalone = (navigator as Navigator & { standalone?: boolean }).standalone === true;
  return standalone || window.matchMedia("(display-mode: standalone)").matches;
}

export async function registrarServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) return null;
  return navigator.serviceWorker.register(CAMINHO_SW, { scope: "/", updateViaCache: "none" });
}

function chaveParaBytes(base64Url: string): Uint8Array<ArrayBuffer> {
  const base64 = (base64Url + "=".repeat((4 - (base64Url.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  const bruto = atob(base64);
  const bytes = new Uint8Array(new ArrayBuffer(bruto.length));
  for (let i = 0; i < bruto.length; i += 1) bytes[i] = bruto.charCodeAt(i);
  return bytes;
}

function mesmaChave(inscricao: PushSubscription, chavePublica: string): boolean {
  const atual = inscricao.options.applicationServerKey;
  if (!atual) return true;
  const esperada = chaveParaBytes(chavePublica);
  const recebida = new Uint8Array(atual);
  return recebida.length === esperada.length && recebida.every((byte, i) => byte === esperada[i]);
}

async function enviarAoServidor(metodo: "POST" | "DELETE", corpo: unknown): Promise<void> {
  const resposta = await fetch("/api/push/inscricao", {
    method: metodo,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(corpo),
  });
  if (!resposta.ok) throw new Error(`O servidor recusou a inscrição (HTTP ${resposta.status}).`);
}

/**
 * Inscrição atual deste aparelho, já sincronizada com o servidor. Se as chaves VAPID mudaram,
 * a inscrição antiga não recebe mais nada: é trocada por uma nova.
 */
export async function sincronizarInscricao(chavePublica: string): Promise<PushSubscription | null> {
  const registro = await registrarServiceWorker();
  if (!registro) return null;
  const atual = await registro.pushManager.getSubscription();
  if (!atual) return null;
  if (Notification.permission !== "granted") return null;

  if (!mesmaChave(atual, chavePublica)) {
    await atual.unsubscribe();
    await enviarAoServidor("DELETE", { endpoint: atual.endpoint }).catch(() => {});
    return inscrever(chavePublica);
  }
  await enviarAoServidor("POST", atual.toJSON());
  return atual;
}

/** Pede a permissão (precisa vir de um toque da usuária) e inscreve este aparelho. */
export async function inscrever(chavePublica: string): Promise<PushSubscription> {
  const permissao = await Notification.requestPermission();
  if (permissao !== "granted") throw new ErroPermissao(permissao);

  const registro = (await registrarServiceWorker()) ?? (await navigator.serviceWorker.ready);
  await navigator.serviceWorker.ready;
  const inscricao =
    (await registro.pushManager.getSubscription()) ??
    (await registro.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: chaveParaBytes(chavePublica) }));
  await enviarAoServidor("POST", inscricao.toJSON());
  return inscricao;
}

export async function cancelarInscricao(): Promise<void> {
  const registro = await navigator.serviceWorker.getRegistration("/");
  const inscricao = await registro?.pushManager.getSubscription();
  if (!inscricao) return;
  await enviarAoServidor("DELETE", { endpoint: inscricao.endpoint });
  await inscricao.unsubscribe();
}

export class ErroPermissao extends Error {
  constructor(readonly permissao: NotificationPermission) {
    super(permissao === "denied" ? "As notificações estão bloqueadas para este site." : "A permissão não foi concedida.");
  }
}

// ---------------------------------------------------------------------------
// Instalação do app (Chrome/Samsung Internet disparam `beforeinstallprompt`)
// ---------------------------------------------------------------------------

export interface EventoInstalacao extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export const EVENTO_INSTALACAO_MUDOU = "radar:instalacao";

let pedidoInstalacao: EventoInstalacao | null = null;

/** O evento chega cedo, antes da tela de Configurações abrir: guardamos para o botão "Instalar app". */
export function escutarInstalacao(): () => void {
  const aoPoderInstalar = (evento: Event) => {
    evento.preventDefault();
    pedidoInstalacao = evento as EventoInstalacao;
    window.dispatchEvent(new Event(EVENTO_INSTALACAO_MUDOU));
  };
  const aoInstalar = () => {
    pedidoInstalacao = null;
    window.dispatchEvent(new Event(EVENTO_INSTALACAO_MUDOU));
  };
  window.addEventListener("beforeinstallprompt", aoPoderInstalar);
  window.addEventListener("appinstalled", aoInstalar);
  return () => {
    window.removeEventListener("beforeinstallprompt", aoPoderInstalar);
    window.removeEventListener("appinstalled", aoInstalar);
  };
}

export function podeInstalar(): boolean {
  return pedidoInstalacao !== null;
}

/** Abre o diálogo nativo de instalação. Devolve true se a usuária aceitou. */
export async function instalarApp(): Promise<boolean> {
  const pedido = pedidoInstalacao;
  if (!pedido) return false;
  await pedido.prompt();
  const { outcome } = await pedido.userChoice;
  pedidoInstalacao = null;
  window.dispatchEvent(new Event(EVENTO_INSTALACAO_MUDOU));
  return outcome === "accepted";
}
