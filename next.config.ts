import type { NextConfig } from "next";
import { CABECALHOS_FIXOS } from "./src/seguranca/cabecalhos";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: "/:path*",
        headers: CABECALHOS_FIXOS,
      },
    ];
  },
};

export default nextConfig;
