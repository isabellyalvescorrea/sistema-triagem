-- Radar de Freelas — limite diário de IA conservador (fase 6)
-- A cota gratuita do Gemini só aparece no AI Studio da conta. Enquanto não for confirmada,
-- o teto é 40 requisições por dia. Só altera se ainda estiver no valor provisório (200),
-- para nunca sobrescrever um ajuste feito no painel.
update public.configuracoes
set valores = jsonb_set(valores, '{limiteDiarioIA}', '40'::jsonb),
    atualizado_em = now()
where id = true
  and (valores ->> 'limiteDiarioIA')::int = 200;
