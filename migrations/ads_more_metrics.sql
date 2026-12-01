-- Mais métricas por anúncio/dia (vídeo, cliques de saída e rankings de qualidade do Meta).
-- Rode no SQL do Supabase. Pode rodar mais de uma vez.
ALTER TABLE public.ads_insights_daily
  ADD COLUMN IF NOT EXISTS outbound_clicks BIGINT,
  ADD COLUMN IF NOT EXISTS thruplays BIGINT,
  ADD COLUMN IF NOT EXISTS video_p25 BIGINT,
  ADD COLUMN IF NOT EXISTS video_p50 BIGINT,
  ADD COLUMN IF NOT EXISTS video_p75 BIGINT,
  ADD COLUMN IF NOT EXISTS video_p100 BIGINT,
  ADD COLUMN IF NOT EXISTS quality_ranking TEXT,
  ADD COLUMN IF NOT EXISTS engagement_rate_ranking TEXT,
  ADD COLUMN IF NOT EXISTS conversion_rate_ranking TEXT;
