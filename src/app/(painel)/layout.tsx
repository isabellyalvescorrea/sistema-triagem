import { Navegacao, type GrupoNavegacao } from "@/components/navegacao";
import { RegistroServiceWorker } from "@/components/registro-sw";
import { modalidades } from "@/modalidades";
import { exigirSessao } from "@/seguranca/servidor";
import { sair } from "./acoes";

/**
 * Todas as rotas do painel exigem sessão. O proxy já barra antes; esta checagem é a segunda camada.
 * O menu é gerado a partir das modalidades registradas (CLAUDE.md, seção 3).
 */
function montarMenu(): GrupoNavegacao[] {
  const umaSo = modalidades.length === 1;
  const porModalidade: GrupoNavegacao[] = modalidades.map((modalidade) => ({
    titulo: umaSo ? null : modalidade.nome,
    itens: [
      { href: "/", rotulo: "Painel", rotuloCurto: "Início", icone: "inicio" },
      { href: "/oportunidades", rotulo: "Oportunidades", rotuloCurto: "Oportunid.", icone: "lista" },
      { href: "/descartadas", rotulo: "Descartadas", rotuloCurto: "Descartes", icone: "arquivo" },
    ],
  }));
  return [
    ...porModalidade,
    {
      titulo: "Sistema",
      itens: [
        { href: "/fontes", rotulo: "Fontes e uso", rotuloCurto: "Fontes", icone: "pulso" },
        { href: "/configuracoes", rotulo: "Configurações", rotuloCurto: "Ajustes", icone: "ajustes" },
      ],
    },
  ];
}

export default async function LayoutPainel({ children }: LayoutProps<"/">) {
  await exigirSessao();
  return (
    <div className="flex min-h-full flex-1">
      <RegistroServiceWorker />
      <Navegacao grupos={montarMenu()} acaoSair={sair} />
      <div className="flex min-w-0 flex-1 flex-col lg:pl-64">
        <main className="mx-auto w-full max-w-4xl flex-1 px-4 pb-[calc(5.5rem+env(safe-area-inset-bottom))] pt-[max(1.25rem,env(safe-area-inset-top))] sm:px-6 lg:px-10 lg:pb-12 lg:pt-10">
          {children}
        </main>
      </div>
    </div>
  );
}
