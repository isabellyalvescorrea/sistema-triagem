import { describe, expect, it } from "vitest";
import { lerAmbienteSeguranca } from "./ambiente";
import { CABECALHOS_FIXOS, montarCsp } from "./cabecalhos";
import { codificarPinHash, decodificarPinHash, formatoPinValido, gerarHashPin, pinConfere } from "./pin";
import { destinoSeguro, ehRotaApi, ehRotaPublica } from "./rotas";

describe("rotas públicas", () => {
  it.each(["/entrar", "/manifest.webmanifest", "/sw.js", "/robots.txt", "/icons/192.png", "/icons/maskable-512.png"])(
    "%s não exige sessão",
    (caminho) => expect(ehRotaPublica(caminho)).toBe(true),
  );

  it.each(["/", "/oportunidades", "/oportunidades/123", "/api/varredura", "/entrar/outra", "/icons", "/sw.js.map"])(
    "%s exige sessão",
    (caminho) => expect(ehRotaPublica(caminho)).toBe(false),
  );

  it("identifica rotas de API", () => {
    expect(ehRotaApi("/api")).toBe(true);
    expect(ehRotaApi("/api/varredura")).toBe(true);
    expect(ehRotaApi("/apis")).toBe(false);
  });
});

describe("destino após o login", () => {
  it("mantém caminhos internos", () => {
    expect(destinoSeguro("/oportunidades/abc?aba=detalhe")).toBe("/oportunidades/abc?aba=detalhe");
  });

  it.each([null, "", "https://site-malicioso.com", "//site-malicioso.com", "/\\site-malicioso.com", "javascript:alert(1)", "/entrar", "/entrar?de=/", "/api/varredura", "/a\nb"])(
    "troca %j pela página inicial",
    (destino) => expect(destinoSeguro(destino)).toBe("/"),
  );
});

describe("PIN", () => {
  it("aceita só de 6 a 12 números", () => {
    expect(formatoPinValido("123456")).toBe(true);
    expect(formatoPinValido("123456789012")).toBe(true);
    expect(formatoPinValido("12345")).toBe(false);
    expect(formatoPinValido("1234567890123")).toBe(false);
    expect(formatoPinValido("12345a")).toBe(false);
    expect(formatoPinValido(" 123456")).toBe(false);
  });

  it("gera hash bcrypt que confere só com o PIN certo", async () => {
    const hash = await gerarHashPin("482913", 4);
    expect(hash).toMatch(/^\$2[aby]\$04\$/);
    expect(await pinConfere("482913", hash)).toBe(true);
    expect(await pinConfere("482914", hash)).toBe(false);
    expect(await pinConfere("abc", hash)).toBe(false);
  });

  it("aceita PIN_HASH em base64 ou puro e recusa valores inválidos", async () => {
    const hash = await gerarHashPin("482913", 4);
    expect(decodificarPinHash(codificarPinHash(hash))).toBe(hash);
    expect(decodificarPinHash(hash)).toBe(hash);
    expect(decodificarPinHash(`  ${codificarPinHash(hash)}\n`)).toBe(hash);
    expect(decodificarPinHash("482913")).toBeNull();
    expect(decodificarPinHash("")).toBeNull();
    expect(decodificarPinHash(undefined)).toBeNull();
  });
});

describe("ambiente de segurança", () => {
  it("aponta o que falta e nunca lança", () => {
    const ambiente = lerAmbienteSeguranca({ NODE_ENV: "production", SESSION_SECRET: "curto" });
    expect(ambiente.configurado).toBe(false);
    expect(ambiente.producao).toBe(true);
    if (!ambiente.configurado) {
      expect(ambiente.faltando).toHaveLength(2);
    }
  });

  it("fica configurado com segredo longo e hash válido", async () => {
    const hash = await gerarHashPin("482913", 4);
    const ambiente = lerAmbienteSeguranca({
      NODE_ENV: "development",
      SESSION_SECRET: "s".repeat(32),
      PIN_HASH: codificarPinHash(hash),
    });
    expect(ambiente).toEqual({ configurado: true, sessionSecret: "s".repeat(32), pinHash: hash, producao: false });
  });
});

describe("cabeçalhos de segurança", () => {
  const valor = (nome: string) => CABECALHOS_FIXOS.find(({ key }) => key === nome)?.value;

  it("inclui os cabeçalhos exigidos pela especificação", () => {
    expect(valor("X-Frame-Options")).toBe("DENY");
    expect(valor("Referrer-Policy")).toBe("same-origin");
    expect(valor("X-Robots-Tag")).toContain("noindex");
  });

  it("monta CSP restritiva em produção", () => {
    const csp = montarCsp("abc123", false);
    expect(csp).toContain("script-src 'self' 'nonce-abc123' 'strict-dynamic'");
    expect(csp).toContain("style-src 'self' 'nonce-abc123'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).not.toContain("unsafe-eval");
    expect(csp).not.toMatch(/https?:\/\//);
  });

  it("libera eval e websocket só em desenvolvimento", () => {
    const csp = montarCsp("abc123", true);
    expect(csp).toContain("'unsafe-eval'");
    expect(csp).toContain("connect-src 'self' ws: wss:");
  });
});
