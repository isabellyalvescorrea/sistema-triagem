-- Radar de Freelas — modelo que fez cada análise (fase 6)
-- O principal (GEMINI_MODEL) pode ceder lugar ao reserva (GEMINI_MODEL_RESERVA) quando está sobrecarregado.
-- Guardar o modelo permite comparar a qualidade das análises e aparece no painel.

alter table public.oportunidades
  add column if not exists modelo_ia text;

comment on column public.oportunidades.modelo_ia is
  'Modelo de IA que fez a análise (ex.: gemini-3.8-flash ou o reserva gemini-3.5-flash-lite).';
