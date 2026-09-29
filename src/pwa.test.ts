import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { ehRotaPublica } from "./seguranca/rotas";
import { COR_FUNDO_TEMA } from "./tema";

/** PWA (CLAUDE.md, seção 10): manifest, ícones e service worker. */

const raiz = join(__dirname, "..");
const manifest = JSON.parse(readFileSync(join(raiz, "public", "manifest.webmanifest"), "utf8")) as {
  name: string;
  display: string;
  start_url: string;
  theme_color: string;
  background_color: string;
  icons: { src: string; sizes: string; purpose: string }[];
};

function tamanhoPng(caminho: string): string {
  const png = readFileSync(caminho);
  return `${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`;
}

describe("manifest", () => {
  it("nome, modo standalone e início no painel", () => {
    expect(manifest).toMatchObject({ name: "Radar de Freelas", display: "standalone", start_url: "/" });
  });

  it("barra de status e tela de abertura nascem no tom escuro do tema padrão", () => {
    expect(manifest.theme_color).toBe(COR_FUNDO_TEMA.escuro);
    expect(manifest.background_color).toBe(COR_FUNDO_TEMA.escuro);
  });

  it("tem ícones 192 e 512, comuns e maskable, e cada arquivo existe no tamanho declarado", () => {
    for (const purpose of ["any", "maskable"]) {
      expect(manifest.icons.filter((icone) => icone.purpose === purpose).map((icone) => icone.sizes).sort()).toEqual([
        "192x192",
        "512x512",
      ]);
    }
    for (const icone of manifest.icons) {
      const arquivo = join(raiz, "public", icone.src);
      expect(existsSync(arquivo), icone.src).toBe(true);
      expect(tamanhoPng(arquivo), icone.src).toBe(icone.sizes);
    }
  });

  it("manifest, service worker e ícones são públicos (a tela do PIN e a instalação precisam deles)", () => {
    for (const caminho of ["/manifest.webmanifest", "/sw.js", ...manifest.icons.map((icone) => icone.src)]) {
      expect(ehRotaPublica(caminho), caminho).toBe(true);
    }
  });
});

describe("service worker", () => {
  const sw = readFileSync(join(raiz, "public", "sw.js"), "utf8");

  it("trata push, clique e troca de inscrição", () => {
    for (const evento of ["push", "notificationclick", "pushsubscriptionchange"]) {
      expect(sw).toContain(`addEventListener("${evento}"`);
    }
  });

  it("usa ícones que existem", () => {
    for (const [, caminho] of sw.matchAll(/"(\/icons\/[^"]+)"/g)) {
      expect(existsSync(join(raiz, "public", caminho)), caminho).toBe(true);
    }
  });
});
