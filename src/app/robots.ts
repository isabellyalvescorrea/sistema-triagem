import type { MetadataRoute } from "next";

/** Sistema pessoal: invisível para buscadores (CLAUDE.md, seção 11). */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", disallow: "/" },
  };
}
