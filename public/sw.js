/*
 * Service worker do Radar de Freelas (CLAUDE.md, seção 10).
 * - Recebe o push e mostra a notificação.
 * - O clique abre /oportunidades/[id] (ou a lista, na notificação agrupada), reaproveitando
 *   a janela do app se ela já estiver aberta.
 * - Se o navegador trocar a inscrição, renova e avisa o servidor.
 * Não guarda nada em cache: o painel sempre mostra dados atuais.
 */

const ICONE = "/icons/icone-192.png";
const SELO = "/icons/selo-96.png";

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (evento) => {
  evento.waitUntil(self.clients.claim());
});

/** Só caminhos internos: uma mensagem nunca abre site de fora. */
function caminhoSeguro(url) {
  if (typeof url !== "string" || !url.startsWith("/") || url.startsWith("//") || url.startsWith("/\\")) return "/";
  return url;
}

function lerMensagem(dados) {
  const padrao = { titulo: "Radar de Freelas", corpo: "Novas oportunidades para ver.", url: "/", tag: "radar" };
  if (!dados) return padrao;
  try {
    const json = dados.json();
    return {
      titulo: typeof json.titulo === "string" && json.titulo ? json.titulo : padrao.titulo,
      corpo: typeof json.corpo === "string" ? json.corpo : padrao.corpo,
      url: caminhoSeguro(json.url),
      tag: typeof json.tag === "string" && json.tag ? json.tag : padrao.tag,
    };
  } catch {
    return { ...padrao, corpo: dados.text() || padrao.corpo };
  }
}

self.addEventListener("push", (evento) => {
  const mensagem = lerMensagem(evento.data);
  evento.waitUntil(
    self.registration.showNotification(mensagem.titulo, {
      body: mensagem.corpo,
      icon: ICONE,
      badge: SELO,
      tag: mensagem.tag,
      renotify: true,
      lang: "pt-BR",
      timestamp: Date.now(),
      vibrate: [180, 80, 180],
      data: { url: mensagem.url },
    }),
  );
});

async function abrir(caminho) {
  const destino = new URL(caminho, self.location.origin).href;
  const janelas = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
  for (const janela of janelas) {
    if (new URL(janela.url).origin !== self.location.origin) continue;
    try {
      const navegada = janela.url === destino ? janela : await janela.navigate(destino);
      if (navegada) return navegada.focus();
    } catch {
      // Janela não controlada por este service worker: abre uma nova abaixo.
    }
  }
  return self.clients.openWindow(destino);
}

self.addEventListener("notificationclick", (evento) => {
  evento.notification.close();
  evento.waitUntil(abrir(caminhoSeguro(evento.notification.data && evento.notification.data.url)));
});

self.addEventListener("pushsubscriptionchange", (evento) => {
  const opcoes = evento.oldSubscription && evento.oldSubscription.options;
  if (!opcoes || !opcoes.applicationServerKey) return;
  evento.waitUntil(
    (async () => {
      const nova =
        evento.newSubscription ||
        (await self.registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: opcoes.applicationServerKey,
        }));
      await fetch("/api/push/inscricao", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(nova.toJSON()),
      });
      if (evento.oldSubscription) {
        await fetch("/api/push/inscricao", {
          method: "DELETE",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ endpoint: evento.oldSubscription.endpoint }),
        });
      }
    })(),
  );
});
