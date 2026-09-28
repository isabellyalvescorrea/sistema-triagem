import type { PerfilModalidade } from '@/core/tipos';

/**
 * Perfil de triagem da modalidade freelancer (CLAUDE.md, seção 7).
 * O critério é regra de negócio: ajustes de julgamento da IA começam por aqui.
 */

const criterio = `Você faz a triagem de projetos freelance para uma desenvolvedora web especializada em landing pages e sites. Julgue pelo SIGNIFICADO DO PEDIDO, nunca pela presença de palavras específicas. Clientes leigos raramente dizem "landing page": dizem "preciso de uma página pra divulgar meu curso", "quero estar na internet", "algo pra mostrar meus serviços e o pessoal me chamar no WhatsApp", "refazer meu site antigo".

ENCAIXA: qualquer site de apresentação, divulgação ou venda que o cliente perceba como "um site pronto": landing pages, páginas de vendas, sites institucionais, one-pages, portfólios, páginas de captura, redesigns. Vale feito sob medida ou em WordPress, incluindo formulário de contato, blog simples, botão de WhatsApp e integrações prontas (Pixel, Google Analytics, ferramentas de e-mail marketing).

NÃO ENCAIXA: qualquer pedido com login de usuários, área de membros, painel administrativo sob medida, e-commerce com gestão de estoque, sistema com banco de dados próprio, app mobile, manutenção contínua, suporte mensal, correção ou evolução de sistema existente, vagas de emprego (CLT/PJ fixo).

TALVEZ: pedidos mistos (ex.: "site + manutenção opcional", "landing page que depois vai virar loja") ou escopo vago demais para julgar. Na dúvida entre "encaixa" e "não encaixa", use "talvez". Nunca descarte por falta de informação.

PORTFÓLIO: indique o case mais próximo quando houver. Isso é apenas uma sugestão para a proposta: ter ou não ter case parecido NÃO altera a nota nem o veredito.`;

/** Pesos da nota de 0 a 100. A soma precisa ser exatamente 100. */
const pesos = {
  aderenciaPerfil: 35,  // quão claramente é um site do tipo que ela faz
  concorrencia: 20,     // menos propostas e menos interessados = mais pontos
  recencia: 15,         // quanto mais novo, melhor
  clarezaEscopo: 10,    // pedido bem descrito fecha mais fácil
  sinaisCliente: 10,    // nota do cliente e nº de avaliações (o que as fontes mostram publicamente)
  orcamento: 10,        // referência de R$ 250 por landing page; abaixo reduz e alerta, nunca descarta; "a combinar" e "aberto" são neutros
} satisfies Record<string, number>;

export const perfilFreelancer: PerfilModalidade = {
  modalidade: 'freelancer',
  criterio,
  pesos,
  exemplos: [
    {
      texto: 'Sou nutricionista e quero uma página pra divulgar meu atendimento online, com os planos e um botão pro pessoal me chamar no WhatsApp.',
      veredito: 'encaixa',
      motivo: 'Página de divulgação de serviço com CTA de WhatsApp: landing page clássica, mesmo sem usar o termo.',
    },
    {
      texto: 'Meu site é de 2015, está feio e não abre direito no celular. Quero refazer do zero com a cara mais moderna. Pode ser WordPress.',
      veredito: 'encaixa',
      motivo: 'Redesign de site institucional, responsivo, em WordPress: dentro do escopo.',
    },
    {
      texto: 'Vou lançar um curso de confeitaria e preciso de uma página de vendas com depoimentos, bônus e link pro checkout da Hotmart. Também quero o Pixel do Facebook.',
      veredito: 'encaixa',
      motivo: 'Página de vendas com checkout externo e Pixel, que são integrações prontas.',
    },
    {
      texto: 'Quero estar na internet. Tenho uma oficina mecânica e os clientes perguntam se tenho site.',
      veredito: 'encaixa',
      motivo: 'Site de presença/apresentação de negócio local; escopo simples, ainda que pouco descrito.',
    },
    {
      texto: 'Preciso de uma landing page para captar leads agora, mas no futuro quero transformar em loja virtual com vários produtos.',
      veredito: 'talvez',
      motivo: 'A entrega imediata encaixa, mas o plano de virar loja pode puxar para e-commerce com estoque.',
    },
    {
      texto: 'Procuro alguém para criar um site e depois cuidar das atualizações mensais.',
      veredito: 'talvez',
      motivo: 'Criação de site encaixa; a manutenção mensal não. Pedido misto.',
    },
    {
      texto: 'Preciso de uma plataforma de cursos com login para alunos, área de membros e certificado automático.',
      veredito: 'nao_encaixa',
      motivo: 'Login de usuários e área de membros são sistema, não site de apresentação.',
    },
    {
      texto: 'Meu sistema em Laravel está dando erro no relatório de vendas, preciso de alguém para corrigir e adicionar um filtro.',
      veredito: 'nao_encaixa',
      motivo: 'Correção e evolução de sistema existente com banco de dados próprio.',
    },
    {
      texto: 'Vaga para desenvolvedor front-end PJ, 40h semanais, contrato de 12 meses.',
      veredito: 'nao_encaixa',
      motivo: 'Vaga de emprego fixa, não projeto freelance.',
    },
    {
      texto: 'Quero um aplicativo para Android e iPhone de agendamento para minha barbearia.',
      veredito: 'nao_encaixa',
      motivo: 'App mobile com agendamento é sistema, fora do perfil de sites.',
    },
  ],
};
