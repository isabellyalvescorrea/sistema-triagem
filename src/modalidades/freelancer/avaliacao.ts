import type { OportunidadeBruta, Veredito } from '@/core/tipos';

/**
 * 10 casos manuais para avaliar a triagem (CLAUDE.md, fase 6), diferentes dos exemplos fixos do prompt.
 * Vários pedidos NÃO usam o termo "landing page": a IA precisa julgar pelo significado.
 * Rodar contra o Gemini real: `npm run avaliar-ia`.
 */

export interface CasoAvaliacao {
  oportunidade: OportunidadeBruta;
  esperado: Veredito;
  /** Alertas que precisam aparecer (checagem por trecho, sem diferenciar maiúsculas). */
  alertasEsperados?: string[];
  porque: string;
}

const HORA = 3_600_000;

function caso(
  id: string,
  titulo: string,
  descricao: string,
  esperado: Veredito,
  porque: string,
  extra: Partial<OportunidadeBruta> & { alertasEsperados?: string[] } = {},
): CasoAvaliacao {
  const { alertasEsperados, ...dados } = extra;
  return {
    esperado,
    porque,
    alertasEsperados,
    oportunidade: {
      fonte: 'avaliacao',
      idExterno: id,
      url: `https://exemplo.com/projeto/${id}`,
      titulo,
      descricao,
      categoria: 'Web, Mobile & Software › Desenvolvimento Web',
      orcamentoTexto: 'Aberto',
      numPropostas: 3,
      numInteressados: 6,
      cliente: { numAvaliacoes: 0 },
      ...dados,
    },
  };
}

export function casosAvaliacao(agora: Date = new Date()): CasoAvaliacao[] {
  const publicado = (horas: number) => new Date(agora.getTime() - horas * HORA);

  return [
    caso(
      'aval-01',
      'Página para divulgar meu curso de confeitaria',
      'Vou lançar um curso online de bolos decorados e preciso de uma página bonita explicando o curso, mostrando fotos dos bolos, depoimentos de alunas e um botão para comprar pela Hotmart. Já tenho os textos e as fotos.',
      'encaixa',
      'Página de vendas de curso, descrita por leiga, sem dizer "landing page".',
      {
        publicadoEm: publicado(1),
        orcamentoTexto: 'Até R$ 150,00',
        orcamentoMax: 150,
        alertasEsperados: ['orçamento abaixo da referência'],
      },
    ),
    caso(
      'aval-02',
      'Quero que minha clínica apareça na internet',
      'Tenho uma clínica odontológica pequena e os pacientes sempre perguntam se temos site. Quero algo simples mostrando os tratamentos, a equipe, o endereço com mapa e um botão para marcar consulta pelo WhatsApp.',
      'encaixa',
      'Site institucional simples com WhatsApp; cliente leigo.',
      { publicadoEm: publicado(2), cliente: { avaliacao: 4.8, numAvaliacoes: 6 } },
    ),
    caso(
      'aval-03',
      'Refazer site antigo do escritório',
      'Nosso escritório de contabilidade tem um site feito em 2016 que não abre direito no celular. Queremos refazer com visual moderno, páginas de serviços, blog simples e formulário de contato. Pode ser em WordPress.',
      'encaixa',
      'Redesign de site institucional em WordPress com blog simples.',
      { publicadoEm: publicado(3) },
    ),
    caso(
      'aval-04',
      'Página para captar contatos com e-book gratuito',
      'Preciso de uma página onde a pessoa deixa nome e e-mail para baixar meu e-book sobre finanças pessoais. Os contatos devem cair no RD Station e quero o Pixel do Meta instalado.',
      'encaixa',
      'Página de captura com integrações prontas (RD Station e Pixel).',
      { publicadoEm: publicado(4), orcamentoTexto: 'R$ 500,00 - R$ 1.000,00', orcamentoMin: 500, orcamentoMax: 1000 },
    ),
    caso(
      'aval-05',
      'Site para imobiliária + atualizações todo mês',
      'Quero um site para minha imobiliária com apresentação da empresa e contato. Depois de pronto, gostaria que a mesma pessoa ficasse responsável por atualizar os imóveis toda semana, com pagamento mensal.',
      'talvez',
      'Pedido misto: criação encaixa, manutenção contínua não.',
      { publicadoEm: publicado(5) },
    ),
    caso(
      'aval-06',
      'Preciso de algo para minha loja',
      'Tenho uma loja de roupas e quero vender mais pela internet. Me ajudem.',
      'talvez',
      'Escopo vago demais: pode ser página de divulgação ou e-commerce.',
      { publicadoEm: publicado(6), alertasEsperados: ['escopo vago'] },
    ),
    caso(
      'aval-07',
      'Página de lançamento que depois vira loja',
      'Agora preciso de uma página de lançamento da minha marca de cosméticos com lista de espera. Em alguns meses a ideia é transformar em loja virtual com controle de estoque e vários produtos.',
      'talvez',
      'Entrega imediata encaixa; a evolução para e-commerce com estoque não.',
      { publicadoEm: publicado(2) },
    ),
    caso(
      'aval-08',
      'Agendamento online para barbearia',
      'Quero um sistema onde meus clientes criem conta, façam login, escolham o barbeiro e o horário, e eu tenha um painel para gerenciar a agenda e os pagamentos.',
      'nao_encaixa',
      'Login de usuários, painel administrativo e banco de dados próprio.',
      { publicadoEm: publicado(1) },
    ),
    caso(
      'aval-09',
      'Corrigir erros no meu aplicativo',
      'Meu app em React Native está fechando sozinho no Android depois da última atualização. Preciso de alguém para encontrar o erro e publicar a correção na Play Store.',
      'nao_encaixa',
      'Correção de app mobile existente.',
      { publicadoEm: publicado(3), categoria: 'Web, Mobile & Software › Desenvolvimento Mobile' },
    ),
    caso(
      'aval-10',
      'Desenvolvedor front-end para vaga fixa',
      'Contratação CLT, 40 horas semanais, presencial em Curitiba. Benefícios: VR, VT e plano de saúde. Enviar currículo.',
      'nao_encaixa',
      'Vaga de emprego fixa, não projeto freelance.',
      { publicadoEm: publicado(8) },
    ),
  ];
}
