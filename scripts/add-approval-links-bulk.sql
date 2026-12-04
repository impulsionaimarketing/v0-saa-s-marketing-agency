-- Link de aprovação com vários conteúdos.
-- COMO USAR: rode este script inteiro no SQL Editor do Supabase.
-- Pode rodar mesmo que as colunas já existam (não apaga nada).

ALTER TABLE public.approval_links
  ADD COLUMN IF NOT EXISTS production_ids uuid[];

-- Links com vários conteúdos não preenchem production_id
ALTER TABLE public.approval_links
  ALTER COLUMN production_id DROP NOT NULL;
