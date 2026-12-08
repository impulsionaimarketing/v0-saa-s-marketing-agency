import { isLinkExpired, linkProductionIds } from '@/lib/approval/rules'

// ─── Tipos ────────────────────────────────────────────────────────────────────
type PublicProductionFile = {
  url: string
  filename: string
  file_type: string
}

export type PublicProduction = {
  id: string
  title: string
  client_name: string
  responsible_name: string
  post_date: string
  caption: string
  status: string
  type: string
  cover_url: string | null
  video_url: string | null
  files: PublicProductionFile[]
}

// ─── Buscar os conteúdos de um link de aprovação ──────────────────────────────
export type LinkProduction = PublicProduction & { adjustment: string | null; approved_by?: string | null }

// Quem aprovou cada conteúdo (RPC SECURITY DEFINER, porque production_approvals
// não tem leitura pela chave pública). Sem a função no banco, volta vazio.
async function getApprovalAuthors(supabase: any, ids: string[]): Promise<Map<string, string>> {
  const authors = new Map<string, string>()
  if (ids.length === 0) return authors
  const { data, error } = await supabase.rpc('get_approval_authors', { p_ids: ids })
  if (error) {
    console.error('[approval] get_approval_authors:', error.message)
    return authors
  }
  for (const row of (data as any[]) || []) {
    const name = (row.approved_by as string)?.trim()
    if (row.production_id && name) authors.set(row.production_id, name)
  }
  return authors
}

export type ApprovalLinkData =
  | { state: 'ok'; productions: LinkProduction[] }
  | { state: 'expired' }
  | { state: 'invalid' }

export async function getApprovalByToken(token: string): Promise<ApprovalLinkData> {
  const { createClient } = await import('@supabase/supabase-js')

  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  )

  const { data: link, error: linkError } = await supabase
    .from('approval_links')
    .select('*')
    .eq('token', token)
    .maybeSingle()

  if (linkError || !link) return { state: 'invalid' }
  if (isLinkExpired(link)) return { state: 'expired' }

  const productionIds = linkProductionIds(link)
  if (productionIds.length === 0) return { state: 'invalid' }

  const { data: productions, error: prodError } = await supabase
    .from('productions')
    .select(`
      id,
      title,
      caption,
      status,
      type,
      cover_url,
      post_date,
      clients(name),
      production_files(id, filename, url, file_type, uploaded_at)
    `)
    .in('id', productionIds)

  if (prodError || !productions || productions.length === 0) return { state: 'invalid' }

  // Último ajuste pedido em cada conteúdo, para o cliente rever o que escreveu
  const adjustments = new Map<string, string>()
  const { data: feedbackRows } = await supabase.rpc('get_production_feedback')
  for (const row of (feedbackRows as any[]) || []) {
    if (!row.is_client) continue
    if (!productionIds.includes(row.production_id) || adjustments.has(row.production_id)) continue
    const comment = (row.comment as string)?.trim()
    if (comment) adjustments.set(row.production_id, comment)
  }

  const authors = await getApprovalAuthors(supabase, productionIds)

  const mapped: LinkProduction[] = productions.map((p: any) => {
    const files: PublicProductionFile[] = Array.isArray(p.production_files)
      ? [...p.production_files]
          .sort((a, b) => {
            const pa = a.position ?? new Date(a.uploaded_at ?? 0).getTime()
            const pb = b.position ?? new Date(b.uploaded_at ?? 0).getTime()
            return pa - pb
          })
          .map((f) => ({ url: f.url, filename: f.filename, file_type: f.file_type }))
      : []

    return {
      id: p.id,
      title: p.title || 'Conteúdo sem título',
      client_name: p.clients?.name || '',
      responsible_name: '',
      post_date: p.post_date || '',
      caption: p.caption || '',
      status: p.status || '',
      type: p.type || '',
      cover_url: p.cover_url || null,
      video_url: files[0]?.url || null,
      files,
      adjustment: adjustments.get(p.id) ?? null,
      approved_by: authors.get(p.id) ?? null,
    }
  })

  // Na ordem das datas de postagem (sem data por último)
  mapped.sort((a, b) => (a.post_date || '9999').localeCompare(b.post_date || '9999'))

  return { state: 'ok', productions: mapped }
}

// ─── Portal do cliente (link único por client_id) ─────────────────────────────
export type ClientApprovalComment = {
  comment: string
  author_name: string
  created_at: string
}

export type ClientPortalProduction = PublicProduction & {
  post_date_raw: string | null
  adjustments: ClientApprovalComment[]
  approved_by: string | null
}

export type ClientPortalData = {
  clientId: string
  clientName: string
  productions: ClientPortalProduction[]
}

// Busca todas as produções de um cliente (link público baseado no id da tabela
// clients). Usa a anon key, igual ao fluxo por token.
export async function getClientPortalData(clientId: string): Promise<ClientPortalData | null> {
  const { createClient } = await import('@supabase/supabase-js')

  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
  )

  const { data: client, error: clientError } = await supabase
    .from('clients')
    .select('id, name')
    .eq('id', clientId)
    .maybeSingle()

  if (clientError || !client) return null

  // Só interessam ao cliente os conteúdos que passaram/estão no fluxo de aprovação.
  const RELEVANT_STATUSES = ['Aprovação da Ideia', 'Aprovação do Cliente', 'Solicitou Ajuste', 'Aprovado', 'Captação', 'Programado', 'Publicado']

  // IMPORTANTE: não embutir production_comments/production_approvals aqui.
  // Essas tabelas têm RLS sem política de SELECT para anon, então o embed do
  // PostgREST falha a query inteira. Buscamos só o que anon pode ler (mesmo
  // conjunto do fluxo por token) e trazemos os comentários pela RPC abaixo.
  const { data: productions, error: prodError } = await supabase
    .from('productions')
    .select(`
      id,
      title,
      caption,
      status,
      type,
      cover_url,
      post_date,
      created_at,
      clients(name),
      production_files(id, filename, url, file_type, uploaded_at)
    `)
    .eq('client_id', clientId)
    .in('status', RELEVANT_STATUSES)
    .order('created_at', { ascending: false })

  if (prodError) {
    console.error('[v0] Erro ao buscar produções do cliente:', prodError)
    return { clientId: client.id as string, clientName: (client.name as string) || '', productions: [] }
  }

  // Comentários/ajustes do cliente via RPC SECURITY DEFINER (ignora RLS),
  // mesmo padrão usado em /api/productions/feedback.
  const commentsByProduction = new Map<string, ClientApprovalComment[]>()
  const { data: feedbackRows, error: feedbackError } = await supabase.rpc('get_production_feedback')
  if (feedbackError) {
    console.error('[v0] Erro ao buscar feedback do cliente (RPC):', feedbackError)
  } else if (Array.isArray(feedbackRows)) {
    for (const r of feedbackRows as any[]) {
      const text = (r.comment as string)?.trim()
      if (!r.production_id || !text) continue
      // Só o que o cliente pediu (comentários da equipe ficam de fora)
      if (r.is_client === false) continue
      const list = commentsByProduction.get(r.production_id) ?? []
      // Deduplica o mesmo texto (gravado em comments e approvals)
      if (list.some((c) => c.comment.toLowerCase() === text.toLowerCase())) continue
      list.push({
        comment: text,
        author_name: (r.author as string) || 'Cliente',
        created_at: (r.created_at as string) || '',
      })
      commentsByProduction.set(r.production_id, list)
    }
  }

  const authors = await getApprovalAuthors(supabase, (productions || []).map((p: any) => p.id))

  const mapped: ClientPortalProduction[] = (productions || []).map((p: any) => {
    const files: PublicProductionFile[] = Array.isArray(p.production_files)
      ? [...p.production_files]
          .sort((a, b) => {
            const pa = a.position ?? new Date(a.uploaded_at ?? 0).getTime()
            const pb = b.position ?? new Date(b.uploaded_at ?? 0).getTime()
            return pa - pb
          })
          .map((f) => ({ url: f.url, filename: f.filename, file_type: f.file_type }))
      : []

    const adjustments: ClientApprovalComment[] = (commentsByProduction.get(p.id) ?? []).sort(
      (a, b) => new Date(b.created_at ?? 0).getTime() - new Date(a.created_at ?? 0).getTime(),
    )

    return {
      id: p.id,
      title: p.title || 'Conteúdo sem título',
      client_name: p.clients?.name || client.name || '',
      responsible_name: '',
      post_date: p.post_date
        ? new Date(p.post_date).toLocaleDateString('pt-BR', { day: 'numeric', month: 'long' })
        : 'A definir',
      post_date_raw: p.post_date || null,
      caption: p.caption || '',
      status: p.status || '',
      type: p.type || '',
      cover_url: p.cover_url || null,
      video_url: files[0]?.url || null,
      files,
      adjustments,
      approved_by: authors.get(p.id) ?? null,
    }
  })

  return {
    clientId: client.id as string,
    clientName: (client.name as string) || '',
    productions: mapped,
  }
}

export type ApprovalElement = 'capa' | 'midia' | 'legenda'
