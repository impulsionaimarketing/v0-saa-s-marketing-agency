-- Publicação automática no Instagram (fase 2)
-- Pré-requisito: scripts/create-publications-table.sql
-- COMO RODAR: Supabase > SQL Editor, tudo de uma vez.

ALTER TABLE public.publications ADD COLUMN IF NOT EXISTS signature TEXT;      -- prova de que o site agendou
ALTER TABLE public.publications ADD COLUMN IF NOT EXISTS publish_state JSONB; -- etapa em andamento no Instagram

NOTIFY pgrst, 'reload schema';
