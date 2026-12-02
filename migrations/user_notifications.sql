-- Central de notificações por usuário (o sino do topo). Cada aviso também pode virar push.
CREATE TABLE IF NOT EXISTS public.user_notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  type TEXT NOT NULL DEFAULT 'info',   -- task_assigned | task_due | task_overdue | client_approved | client_changes | test | info
  title TEXT NOT NULL,
  body TEXT,
  url TEXT,
  tag TEXT,                            -- evita duplicar o mesmo aviso (ex.: prazo-<demanda>-<data>)
  read_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_user_notifications_user_created ON public.user_notifications (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_user_notifications_user_unread ON public.user_notifications (user_id) WHERE read_at IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_user_notifications_user_tag ON public.user_notifications (user_id, tag) WHERE tag IS NOT NULL AND type IN ('task_due', 'task_overdue');

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.user_notifications TO anon, authenticated, service_role;
ALTER TABLE public.user_notifications DISABLE ROW LEVEL SECURITY;
