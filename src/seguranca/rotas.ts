/**
 * Rotas acessíveis sem sessão (CLAUDE.md, seção 11). Todo o resto exige PIN.
 * `_next/static`, `_next/image` e `favicon.ico` nem passam pelo proxy (ver `config.matcher`).
 */

export const ROTA_ENTRAR = "/entrar";

const ROTAS_PUBLICAS_EXATAS = new Set([ROTA_ENTRAR, "/manifest.webmanifest", "/sw.js", "/robots.txt"]);
const PREFIXOS_PUBLICOS = ["/icons/"];

export function ehRotaPublica(caminho: string): boolean {
  return ROTAS_PUBLICAS_EXATAS.has(caminho) || PREFIXOS_PUBLICOS.some((prefixo) => caminho.startsWith(prefixo));
}

export function ehRotaApi(caminho: string): boolean {
  return caminho === "/api" || caminho.startsWith("/api/");
}

/**
 * Destino após o login. Só aceita caminhos internos, para impedir redirecionamento aberto
 * (ex.: `?de=//site-malicioso.com` ou `?de=https://...`).
 */
export function destinoSeguro(destino: string | null | undefined): string {
  if (!destino || !destino.startsWith("/") || destino.startsWith("//") || destino.startsWith("/\\")) {
    return "/";
  }
  if (/[\u0000-\u001f]/.test(destino)) return "/";
  if (destino === ROTA_ENTRAR || destino.startsWith(`${ROTA_ENTRAR}?`) || ehRotaApi(destino)) return "/";
  return destino;
}
