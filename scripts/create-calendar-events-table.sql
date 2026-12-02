-- Calendário: itens avulsos (reuniões, compromissos, prazos, stories, datas etc.)
-- Demandas, Produção (data de postagem) e Cobranças aparecem no calendário
-- automaticamente, lendo as tabelas que já existem. Aqui ficam só os itens manuais.
-- COMO RODAR: Supabase > SQL Editor, tudo de uma vez.

CREATE TABLE IF NOT EXISTS public.calendar_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  description TEXT,
  type TEXT NOT NULL DEFAULT 'compromisso'
    CHECK (type IN ('publicacao','story','reuniao','prazo','demanda','compromisso','data_comemorativa','pagamento')),
  status TEXT NOT NULL DEFAULT 'pendente'
    CHECK (status IN ('pendente','roteiro','arte','aprovacao','agendado','concluido')),
  starts_at TIMESTAMP WITH TIME ZONE NOT NULL,
  all_day BOOLEAN NOT NULL DEFAULT FALSE,
  client_id UUID REFERENCES public.clients(id) ON DELETE SET NULL,
  responsible_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  link TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_calendar_events_starts_at ON public.calendar_events(starts_at);
CREATE INDEX IF NOT EXISTS idx_calendar_events_client_id ON public.calendar_events(client_id);

-- Sem este GRANT o Supabase responde "permission denied for table calendar_events"
GRANT SELECT, INSERT, UPDATE, DELETE ON public.calendar_events TO anon, authenticated, service_role;

ALTER TABLE public.calendar_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "calendar_events_select" ON public.calendar_events;
DROP POLICY IF EXISTS "calendar_events_insert" ON public.calendar_events;
DROP POLICY IF EXISTS "calendar_events_update" ON public.calendar_events;
DROP POLICY IF EXISTS "calendar_events_delete" ON public.calendar_events;
CREATE POLICY "calendar_events_select" ON public.calendar_events FOR SELECT USING (true);
CREATE POLICY "calendar_events_insert" ON public.calendar_events FOR INSERT WITH CHECK (true);
CREATE POLICY "calendar_events_update" ON public.calendar_events FOR UPDATE USING (true);
CREATE POLICY "calendar_events_delete" ON public.calendar_events FOR DELETE USING (true);
