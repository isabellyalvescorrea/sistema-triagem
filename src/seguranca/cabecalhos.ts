/**
 * Cabeçalhos de segurança (CLAUDE.md, seção 11).
 * - Os fixos são aplicados a todas as respostas por `next.config.ts`, inclusive arquivos estáticos.
 * - A CSP depende de um nonce novo a cada requisição, então é montada no `proxy.ts`.
 */

export const CABECALHOS_FIXOS: { key: string; value: string }[] = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "same-origin" },
  { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
  },
];

export function gerarNonce(): string {
  return Buffer.from(crypto.randomUUID()).toString("base64");
}

/**
 * CSP restritiva: só scripts com o nonce da requisição, nada de terceiros, sem iframes.
 * O navegador nunca fala com Supabase nem Gemini (tudo passa pelo servidor), por isso `connect-src 'self'`.
 */
export function montarCsp(nonce: string, desenvolvimento: boolean): string {
  const diretivas = [
    "default-src 'self'",
    // 'unsafe-eval' só em `next dev`: o React usa eval para reconstruir pilhas de erro.
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${desenvolvimento ? " 'unsafe-eval'" : ""}`,
    // Em dev o Next injeta <style> sem nonce para o hot reload.
    desenvolvimento ? "style-src 'self' 'unsafe-inline'" : `style-src 'self' 'nonce-${nonce}'`,
    // Atributos style="" (ex.: largura de barras de progresso) não aceitam nonce.
    "style-src-attr 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self'",
    `connect-src 'self'${desenvolvimento ? " ws: wss:" : ""}`,
    "worker-src 'self'",
    "manifest-src 'self'",
    "frame-src 'none'",
    "frame-ancestors 'none'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
  ];
  return diretivas.join("; ");
}
