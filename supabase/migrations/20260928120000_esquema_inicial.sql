-- Radar de Freelas — esquema inicial (CLAUDE.md, seção 5)
--
-- Regra de acesso: RLS ativado em TODAS as tabelas e nenhuma política pública.
-- Só o servidor (rotas de API na Vercel e worker no GitHub Actions) acessa o banco, com a service_role,
-- que ignora RLS. Os papéis anon e authenticated não têm privilégio algum.

-- ---------------------------------------------------------------------------
-- oportunidades
-- ---------------------------------------------------------------------------
create table public.oportunidades (
  id               uuid primary key default gen_random_uuid(),
  modalidade       text not null default 'freelancer' check (modalidade in ('freelancer')),
  fonte            text not null check (char_length(fonte) between 1 and 40),
  id_externo       text not null check (char_length(id_externo) between 1 and 200),
  url              text not null check (url ~ '^https?://'),
  titulo           text not null,
  descricao        text not null default '',
  categoria        text,
  orcamento_texto  text,
  orcamento_min    numeric(12, 2) check (orcamento_min >= 0),
  orcamento_max    numeric(12, 2) check (orcamento_max >= 0),
  publicado_em     timestamptz,
  num_propostas    integer check (num_propostas >= 0),
  cliente          jsonb not null default '{}'::jsonb check (jsonb_typeof(cliente) = 'object'),
  veredito         text check (veredito in ('encaixa', 'talvez', 'nao_encaixa')),
  nota             smallint check (nota between 0 and 100),
  motivo           text,
  escopo_resumido  text,
  complexidade     text check (complexidade in ('simples', 'media', 'alta')),
  case_portfolio   text,
  alertas          text[] not null default '{}',
  status           text not null default 'pendente_analise'
                   check (status in ('nova', 'vista', 'proposta_enviada', 'descartada', 'pendente_analise')),
  notificada       boolean not null default false,
  criado_em        timestamptz not null default now(),
  analisado_em     timestamptz,

  constraint oportunidades_fonte_id_externo_unico unique (fonte, id_externo),
  constraint oportunidades_orcamento_coerente
    check (orcamento_min is null or orcamento_max is null or orcamento_min <= orcamento_max),
  -- Uma oportunidade analisada tem veredito e nota; uma pendente ainda não tem.
  constraint oportunidades_analise_completa
    check (status = 'pendente_analise' or (veredito is not null and nota is not null and analisado_em is not null))
);

comment on table public.oportunidades is 'Projetos coletados e sua análise pela IA. Retenção: 60 dias, exceto proposta_enviada.';

create index oportunidades_status_nota_idx on public.oportunidades (status, nota desc);
create index oportunidades_veredito_nota_idx on public.oportunidades (veredito, nota desc);
create index oportunidades_criado_em_idx on public.oportunidades (criado_em desc);
create index oportunidades_pendentes_idx on public.oportunidades (criado_em) where status = 'pendente_analise';

-- ---------------------------------------------------------------------------
-- feedback (vira exemplo no prompt, seção 7)
-- ---------------------------------------------------------------------------
create table public.feedback (
  id               uuid primary key default gen_random_uuid(),
  oportunidade_id  uuid not null references public.oportunidades (id) on delete cascade,
  tipo             text not null check (tipo in ('servia', 'nao_servia')),
  criado_em        timestamptz not null default now()
);

create index feedback_criado_em_idx on public.feedback (criado_em desc);
create index feedback_oportunidade_idx on public.feedback (oportunidade_id);

-- ---------------------------------------------------------------------------
-- propostas (rascunhos gerados sob demanda)
-- ---------------------------------------------------------------------------
create table public.propostas (
  id               uuid primary key default gen_random_uuid(),
  oportunidade_id  uuid not null references public.oportunidades (id) on delete cascade,
  texto            text not null,
  criado_em        timestamptz not null default now()
);

create index propostas_oportunidade_idx on public.propostas (oportunidade_id, criado_em desc);

-- ---------------------------------------------------------------------------
-- varreduras
-- ---------------------------------------------------------------------------
create table public.varreduras (
  id              uuid primary key default gen_random_uuid(),
  origem          text not null check (origem in ('agendada', 'manual')),
  inicio          timestamptz not null default now(),
  fim             timestamptz,
  status          text not null default 'em_andamento'
                  check (status in ('em_andamento', 'concluida', 'falhou', 'fora_da_janela')),
  coletadas       integer not null default 0 check (coletadas >= 0),
  novas           integer not null default 0 check (novas >= 0),
  analisadas      integer not null default 0 check (analisadas >= 0),
  notificadas     integer not null default 0 check (notificadas >= 0),
  requisicoes_ia  integer not null default 0 check (requisicoes_ia >= 0),
  erro            text,
  duracao_seg     integer check (duracao_seg >= 0),

  constraint varreduras_fim_coerente check (fim is null or fim >= inicio)
);

create index varreduras_inicio_idx on public.varreduras (inicio desc);

-- ---------------------------------------------------------------------------
-- fontes_saude
-- ---------------------------------------------------------------------------
create table public.fontes_saude (
  fonte                text primary key,
  ultimo_sucesso       timestamptz,
  falhas_consecutivas  integer not null default 0 check (falhas_consecutivas >= 0),
  ultimo_erro          text,
  ativa                boolean not null default true
);

-- ---------------------------------------------------------------------------
-- uso_ia (contador diário de requisições ao Gemini; dia no fuso America/Sao_Paulo)
-- ---------------------------------------------------------------------------
create table public.uso_ia (
  dia          date primary key,
  requisicoes  integer not null default 0 check (requisicoes >= 0)
);

-- ---------------------------------------------------------------------------
-- push_inscricoes
-- ---------------------------------------------------------------------------
create table public.push_inscricoes (
  endpoint   text primary key check (endpoint ~ '^https://'),
  p256dh     text not null,
  auth       text not null,
  criado_em  timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- tentativas_acesso (força bruta no PIN; IP guardado só como HMAC)
-- ---------------------------------------------------------------------------
create table public.tentativas_acesso (
  ip_hash          text primary key check (ip_hash ~ '^[0-9a-f]{64}$'),
  tentativas       integer not null default 0 check (tentativas >= 0),
  bloqueado_ate    timestamptz,
  ultima_falha_em  timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- configuracoes (linha única, valores da seção 9 em jsonb)
-- ---------------------------------------------------------------------------
create table public.configuracoes (
  id             boolean primary key default true check (id),
  valores        jsonb not null check (jsonb_typeof(valores) = 'object'),
  atualizado_em  timestamptz not null default now()
);

comment on table public.configuracoes is 'Linha única (id = true). Validada por configuracoesSchema em src/core/config.ts.';

-- ---------------------------------------------------------------------------
-- portfolio
-- ---------------------------------------------------------------------------
create table public.portfolio (
  slug          text primary key check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  nome          text not null,
  url           text not null check (url ~ '^https://'),
  nicho         text not null,
  tipo          text not null,
  complexidade  text not null check (complexidade in ('simples', 'media', 'media_alta', 'alta')),
  destaques     text[] not null default '{}',
  ativo         boolean not null default true,
  criado_em     timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Funções
-- ---------------------------------------------------------------------------

-- Soma requisições ao contador do dia de forma atômica e devolve o total atualizado.
create function public.incrementar_uso_ia(p_dia date, p_quantidade integer default 1)
returns integer
language sql
set search_path = ''
as $$
  insert into public.uso_ia as u (dia, requisicoes)
  values (p_dia, greatest(p_quantidade, 0))
  on conflict (dia) do update set requisicoes = u.requisicoes + greatest(p_quantidade, 0)
  returning requisicoes;
$$;

-- Retenção (seção 5): apaga oportunidades com mais de 60 dias, exceto as com proposta enviada.
-- Também limpa registros velhos de tentativas de acesso. Chamada ao fim de cada varredura.
create function public.aplicar_retencao()
returns integer
language plpgsql
set search_path = ''
as $$
declare
  apagadas integer;
begin
  delete from public.oportunidades
  where criado_em < now() - interval '60 days'
    and status <> 'proposta_enviada';
  get diagnostics apagadas = row_count;

  delete from public.tentativas_acesso
  where ultima_falha_em < now() - interval '1 day'
    and (bloqueado_ate is null or bloqueado_ate < now());

  delete from public.uso_ia where dia < (now() at time zone 'America/Sao_Paulo')::date - 90;

  return apagadas;
end;
$$;

-- ---------------------------------------------------------------------------
-- Segurança: RLS em tudo, nenhuma política, nenhum privilégio para anon/authenticated
-- ---------------------------------------------------------------------------
do $$
declare
  tabela text;
begin
  foreach tabela in array array[
    'oportunidades', 'feedback', 'propostas', 'varreduras', 'fontes_saude', 'uso_ia',
    'push_inscricoes', 'tentativas_acesso', 'configuracoes', 'portfolio'
  ]
  loop
    execute format('alter table public.%I enable row level security', tabela);
    execute format('revoke all on table public.%I from anon, authenticated', tabela);
    execute format('grant all on table public.%I to service_role', tabela);
  end loop;
end;
$$;

revoke all on function public.incrementar_uso_ia(date, integer) from public, anon, authenticated;
revoke all on function public.aplicar_retencao() from public, anon, authenticated;
grant execute on function public.incrementar_uso_ia(date, integer) to service_role;
grant execute on function public.aplicar_retencao() to service_role;

-- Tabelas e funções criadas no futuro também nascem fechadas para anon/authenticated.
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on functions from public, anon, authenticated;
