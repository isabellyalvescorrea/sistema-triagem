import type { Metadata } from "next";
import { z } from "zod";
import { CartaoOportunidade } from "@/components/cartao-oportunidade";
import { Aviso, CabecalhoPagina, EstadoVazio, Paginacao } from "@/components/estrutura";
import { IconeArquivo } from "@/components/icones";
import { feedbacksDe, listarDescartadas } from "@/core/db/painel";
import { bancoDoPainel } from "@/servidor/banco";
import { AcoesFeedback } from "../oportunidades/[id]/acoes-oportunidade";

export const metadata: Metadata = { title: "Descartadas" };

export default async function PaginaDescartadas({ searchParams }: PageProps<"/descartadas">) {
  const parametros = await searchParams;
  const pagina = z.coerce.number().int().min(1).max(500).catch(1).parse(parametros.pagina);
  const banco = bancoDoPainel();
  if (!banco.ok) return <Aviso tipo="atencao">O banco não está configurado: defina {banco.faltando.join(" e ")}.</Aviso>;

  const agora = new Date();
  const resultado = await listarDescartadas(banco.db, pagina);
  const feedbacks = await feedbacksDe(
    banco.db,
    resultado.itens.map((item) => item.id),
  );

  return (
    <div className="space-y-5">
      <CabecalhoPagina
        titulo="Descartadas"
        descricao="Projetos que a IA julgou fora do seu perfil. Se algum servia, avise: ele vira exemplo nas próximas análises."
      />

      {resultado.itens.length === 0 ? (
        <EstadoVazio
          icone={<IconeArquivo />}
          titulo="Nenhum projeto descartado"
          descricao="Quando a IA julgar que um projeto não encaixa no seu perfil, ele aparece aqui com o motivo."
        />
      ) : (
        <ul className="space-y-3">
          {resultado.itens.map((oportunidade) => (
            <li key={oportunidade.id} className="space-y-2">
              <CartaoOportunidade oportunidade={oportunidade} agora={agora} mostrarMotivo />
              <div className="px-1">
                <AcoesFeedback id={oportunidade.id} atual={feedbacks.get(oportunidade.id) ?? null} somenteServia />
              </div>
            </li>
          ))}
        </ul>
      )}

      <Paginacao
        pagina={resultado.pagina}
        totalPaginas={resultado.totalPaginas}
        hrefDaPagina={(numero) => (numero > 1 ? `/descartadas?pagina=${numero}` : "/descartadas")}
      />
    </div>
  );
}
