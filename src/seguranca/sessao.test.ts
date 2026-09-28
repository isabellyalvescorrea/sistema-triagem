import { describe, expect, it } from "vitest";
import {
  VALIDADE_SESSAO_SEGUNDOS,
  criarTokenSessao,
  nomeCookieSessao,
  opcoesCookieSessao,
  tokenSessaoValido,
} from "./sessao";

const segredos = {
  sessionSecret: "s".repeat(48),
  pinHash: "$2b$12$abcdefghijklmnopqrstuuABCDEFGHIJKLMNOPQRSTUVWXYZ01234",
};
const agora = new Date("2026-09-28T12:00:00Z");
const depoisDe = (segundos: number) => new Date(agora.getTime() + segundos * 1000);

describe("sessão assinada", () => {
  it("aceita o token que acabou de emitir", () => {
    const token = criarTokenSessao(segredos, agora);
    expect(tokenSessaoValido(token, segredos, agora)).toBe(true);
  });

  it("vale por 30 dias e expira depois disso", () => {
    const token = criarTokenSessao(segredos, agora);
    expect(tokenSessaoValido(token, segredos, depoisDe(VALIDADE_SESSAO_SEGUNDOS - 1))).toBe(true);
    expect(tokenSessaoValido(token, segredos, depoisDe(VALIDADE_SESSAO_SEGUNDOS))).toBe(false);
  });

  it("recusa token adulterado", () => {
    const token = criarTokenSessao(segredos, agora);
    const [conteudo, assinatura] = token.split(".");
    const payload = JSON.parse(Buffer.from(conteudo, "base64url").toString());
    const adulterado = Buffer.from(JSON.stringify({ ...payload, exp: payload.exp + 999_999 })).toString("base64url");

    expect(tokenSessaoValido(`${adulterado}.${assinatura}`, segredos, agora)).toBe(false);
    expect(tokenSessaoValido(`${conteudo}.${assinatura.slice(0, -2)}xx`, segredos, agora)).toBe(false);
  });

  it("recusa token assinado com outro segredo", () => {
    const token = criarTokenSessao({ ...segredos, sessionSecret: "x".repeat(48) }, agora);
    expect(tokenSessaoValido(token, segredos, agora)).toBe(false);
  });

  it("invalida todas as sessões quando o PIN muda", () => {
    const token = criarTokenSessao(segredos, agora);
    const novoPin = { ...segredos, pinHash: segredos.pinHash.replace("abc", "xyz") };
    expect(tokenSessaoValido(token, novoPin, agora)).toBe(false);
  });

  it("recusa lixo sem lançar exceção", () => {
    for (const lixo of [undefined, "", "abc", "a.b.c", "!!!.???", `${Buffer.from("{").toString("base64url")}.x`]) {
      expect(tokenSessaoValido(lixo, segredos, agora)).toBe(false);
    }
  });
});

describe("cookie de sessão", () => {
  it("é httpOnly, sameSite=strict e dura 30 dias", () => {
    expect(opcoesCookieSessao(true)).toEqual({
      httpOnly: true,
      secure: true,
      sameSite: "strict",
      path: "/",
      maxAge: 30 * 24 * 60 * 60,
    });
  });

  it("usa o prefixo __Host- em produção", () => {
    expect(nomeCookieSessao(true)).toBe("__Host-radar-sessao");
    expect(nomeCookieSessao(false)).toBe("radar-sessao");
  });
});
