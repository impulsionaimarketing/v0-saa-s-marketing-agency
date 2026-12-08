-- Mostra na tela do cliente quem aprovou cada conteúdo.
-- COMO USAR: rode este script inteiro no SQL Editor do Supabase.
-- Devolve só o nome de quem aprovou por último, e só dos conteúdos pedidos.

CREATE OR REPLACE FUNCTION get_approval_authors(p_ids uuid[])
RETURNS TABLE (production_id uuid, approved_by text, created_at timestamptz)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT DISTINCT ON (pa.production_id)
    pa.production_id,
    pa.approved_by,
    pa.created_at
  FROM production_approvals pa
  WHERE pa.production_id = ANY(p_ids)
    AND pa.action = 'aprovado'
  ORDER BY pa.production_id, pa.created_at DESC;
$$;

GRANT EXECUTE ON FUNCTION get_approval_authors(uuid[]) TO anon, authenticated;
