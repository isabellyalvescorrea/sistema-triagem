-- Radar de Freelas — dados iniciais
-- Configurações (seção 9) e portfólio (seção 8). Idempotente: rodar de novo não sobrescreve edições feitas no painel.

-- Mantenha estes valores iguais a CONFIGURACOES_PADRAO em src/core/config.ts (um teste confere).
insert into public.configuracoes (id, valores)
values (
  true,
  '{
    "diasVarredura": ["seg", "ter", "qua", "qui", "sex"],
    "janelaHoraria": { "inicio": "08:00", "fim": "22:00" },
    "idadeMaxHoras": 24,
    "maxPropostas": 20,
    "notaMinimaNotificacao": 70,
    "orcamentoReferencia": 250,
    "limiteDiarioIA": 200,
    "tamanhoLote": 20,
    "cooldownManualMin": 10
  }'::jsonb
)
on conflict (id) do nothing;

insert into public.portfolio (slug, nome, url, nicho, tipo, complexidade, destaques)
values
  (
    'vaz-monteiro',
    'Vaz & Monteiro Advocacia',
    'https://vaz-monteiro-advocacia.vercel.app/',
    'Advocacia / serviços profissionais',
    'Site institucional one-page',
    'media',
    array[
      'Áreas de atuação',
      'Equipe',
      'Processo',
      'FAQ',
      'Formulário que gera mensagem pronta no WhatsApp'
    ]
  ),
  (
    'talkwise',
    'Talkwise English',
    'https://talkwise-english.vercel.app',
    'Educação / cursos online',
    'Landing page de captação',
    'media',
    array[
      'Next.js',
      'Formulário de aula experimental',
      'Metodologia em etapas',
      'Depoimentos',
      'FAQ',
      'SEO e Open Graph'
    ]
  ),
  (
    'elena-rostova',
    'Dra. Elena Rostova Psicologia',
    'https://dra-elena-rostova-psicologia.vercel.app/',
    'Saúde / profissionais liberais',
    'Landing page enxuta',
    'simples',
    array[
      'Foco em conversão direta via WhatsApp',
      'Imagens distintas para mobile e desktop'
    ]
  ),
  (
    'floreser',
    'FloreSer',
    'https://floreser-metodo.vercel.app/',
    'Consultoria / serviço premium',
    'Página de vendas longa',
    'media_alta',
    array[
      'Narrativa de vendas',
      'Método em fases',
      'Entregáveis',
      'Depoimentos em vídeo',
      'CTA WhatsApp'
    ]
  )
on conflict (slug) do nothing;
