-- TikTok: contas conectadas e publicação pela fila de Publicações
-- Pré-requisito: scripts/create-publications-table.sql e scripts/add-publications-options.sql
-- COMO RODAR: Supabase > SQL Editor, tudo de uma vez.
--
-- Os tokens do TikTok ficam CRIPTOGRAFADOS (AES-256-GCM) com a chave TIKTOK_TOKEN_KEY
-- (ou, se ela não existir, REPORTS_CRON_SECRET) que só o servidor tem. A chave pública do
-- Supabase enxerga apenas texto embaralhado.

CREATE TABLE IF NOT EXISTS public.tiktok_accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id UUID REFERENCES public.clients(id) ON DELETE CASCADE,
  open_id TEXT NOT NULL UNIQUE,          -- id da conta no TikTok (por aplicativo)
  username TEXT,                         -- @ sem a arroba (pode faltar)
  display_name TEXT,
  avatar_url TEXT,
  access_token_enc TEXT NOT NULL,
  refresh_token_enc TEXT NOT NULL,
  access_expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
  refresh_expires_at TIMESTAMP WITH TIME ZONE,
  scope TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_tiktok_accounts_client_id ON public.tiktok_accounts(client_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.tiktok_accounts TO anon, authenticated, service_role;

ALTER TABLE public.tiktok_accounts ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tiktok_accounts_select" ON public.tiktok_accounts;
DROP POLICY IF EXISTS "tiktok_accounts_insert" ON public.tiktok_accounts;
DROP POLICY IF EXISTS "tiktok_accounts_update" ON public.tiktok_accounts;
DROP POLICY IF EXISTS "tiktok_accounts_delete" ON public.tiktok_accounts;
CREATE POLICY "tiktok_accounts_select" ON public.tiktok_accounts FOR SELECT USING (true);
CREATE POLICY "tiktok_accounts_insert" ON public.tiktok_accounts FOR INSERT WITH CHECK (true);
CREATE POLICY "tiktok_accounts_update" ON public.tiktok_accounts FOR UPDATE USING (true);
CREATE POLICY "tiktok_accounts_delete" ON public.tiktok_accounts FOR DELETE USING (true);

-- Em qual rede cada publicação sai e com qual conta de TikTok
ALTER TABLE public.publications ADD COLUMN IF NOT EXISTS platform TEXT NOT NULL DEFAULT 'instagram';
ALTER TABLE public.publications ADD COLUMN IF NOT EXISTS tiktok_account_id UUID REFERENCES public.tiktok_accounts(id) ON DELETE SET NULL;

NOTIFY pgrst, 'reload schema';
