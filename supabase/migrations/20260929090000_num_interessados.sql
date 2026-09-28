-- Radar de Freelas — nº de interessados (fase 5)
-- Interessados indicam a concorrência que ainda vai chegar e entram no fator "concorrência" da nota (seção 7).

alter table public.oportunidades
  add column if not exists num_interessados integer check (num_interessados >= 0);

comment on column public.oportunidades.num_interessados is
  'Pessoas que demonstraram interesse no projeto e ainda podem enviar proposta.';
