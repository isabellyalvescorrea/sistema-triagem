import { exigirSessao } from "@/seguranca/servidor";

/**
 * Todas as rotas do painel exigem sessão. O proxy já barra antes; esta checagem é a segunda camada,
 * caso uma rota escape do `matcher` no futuro.
 */
export default async function LayoutPainel({ children }: LayoutProps<"/">) {
  await exigirSessao();
  return children;
}
