-- Gerenciador de Publicações (fase 1: fila manual, sem publicar de verdade ainda)
-- Cada linha é uma publicação pronta: vídeo/imagens, legenda, conta de Instagram e data.
-- COMO RODAR: Supabase > SQL Editor, tudo de uma vez.
--
-- IMPORTANTE (segurança): aqui NÃO ficam tokens do Meta. Na fase de publicação
-- real os tokens vão numa tabela separada, sem acesso para a chave pública.

CREATE TABLE IF NOT EXISTS public.publications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id UUID REFERENCES public.clients(id) ON DELETE SET NULL,
  production_id UUID REFERENCES public.productions(id) ON DELETE SET NULL,
  instagram_username TEXT,
  instagram_account_id TEXT,
  format TEXT NOT NULL DEFAULT 'reels'
    CHECK (format IN ('reels','imagem','carrossel','story')),
  title TEXT NOT NULL,
  caption TEXT,
  media JSONB NOT NULL DEFAULT '[]'::jsonb,   -- [{ "url": "...", "type": "video|image", "name": "..." }]
  cover_url TEXT,
  status TEXT NOT NULL DEFAULT 'rascunho'
    CHECK (status IN ('rascunho','pronta','agendada','publicando','publicada','falhou')),
  scheduled_at TIMESTAMP WITH TIME ZONE,
  published_at TIMESTAMP WITH TIME ZONE,
  post_url TEXT,
  external_id TEXT,        -- id da mídia no Instagram (preenchido na publicação real)
  error_message TEXT,
  notes TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_publications_client_id ON public.publications(client_id);
CREATE INDEX IF NOT EXISTS idx_publications_status ON public.publications(status);
CREATE INDEX IF NOT EXISTS idx_publications_scheduled_at ON public.publications(scheduled_at);
CREATE UNIQUE INDEX IF NOT EXISTS idx_publications_production_unique
  ON public.publications(production_id) WHERE production_id IS NOT NULL;

-- Sem este GRANT o Supabase responde "permission denied"
GRANT SELECT, INSERT, UPDATE, DELETE ON public.publications TO anon, authenticated, service_role;

ALTER TABLE public.publications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "publications_select" ON public.publications;
DROP POLICY IF EXISTS "publications_insert" ON public.publications;
DROP POLICY IF EXISTS "publications_update" ON public.publications;
DROP POLICY IF EXISTS "publications_delete" ON public.publications;
CREATE POLICY "publications_select" ON public.publications FOR SELECT USING (true);
CREATE POLICY "publications_insert" ON public.publications FOR INSERT WITH CHECK (true);
CREATE POLICY "publications_update" ON public.publications FOR UPDATE USING (true);
CREATE POLICY "publications_delete" ON public.publications FOR DELETE USING (true);
