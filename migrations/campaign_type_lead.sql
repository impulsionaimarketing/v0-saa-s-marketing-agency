-- Libera o tipo de campanha "Lead" no cadastro de clientes.
-- Rode no SQL do Supabase (se a trava não existir, não faz mal).
ALTER TABLE public.clients DROP CONSTRAINT IF EXISTS clients_campaign_type_check;
ALTER TABLE public.clients
  ADD CONSTRAINT clients_campaign_type_check
  CHECK (campaign_type IN ('Mensagem', 'Mensagens', 'Venda', 'Lead', 'Alcance'));
