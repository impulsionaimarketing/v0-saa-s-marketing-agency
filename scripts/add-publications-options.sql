-- Collab e marcação de perfis nas publicações
-- COMO RODAR: Supabase > SQL Editor, tudo de uma vez.

ALTER TABLE public.publications ADD COLUMN IF NOT EXISTS options JSONB;

NOTIFY pgrst, 'reload schema';
