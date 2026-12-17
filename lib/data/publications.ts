"use server"

import { createClient } from "@/lib/supabase/server"
import { listConnectedInstagram } from "@/lib/data/instagram-lookup"
import { getProductions } from "@/lib/data/productions"
import { signPublication, validateForInstagram, type PublicationOptions } from "@/lib/publishing/engine"
import { validateForTikTok } from "@/lib/publishing/tiktok"
import { graphViaN8n, publishingSecret, runPublishingTick } from "@/lib/publishing/run"

export type PublicationFormat = "reels" | "imagem" | "carrossel" | "story"
export type PublicationStatus =
  | "rascunho" | "pronta" | "agendada" | "publicando" | "publicada" | "falhou"

export interface PublicationMedia {
  url: string
  type: "video" | "image"
  name?: string
}

export interface Publication {
  id: string
  client_id: string | null
  client_name: string | null
  production_id: string | null
  instagram_username: string | null
  instagram_account_id: string | null
  platform?: "instagram" | "tiktok"
  tiktok_account_id?: string | null
  format: PublicationFormat
  title: string
  caption: string | null
  media: PublicationMedia[]
  cover_url: string | null
  status: PublicationStatus
  scheduled_at: string | null
  published_at: string | null
  post_url: string | null
  error_message: string | null
  notes: string | null
  options?: PublicationOptions | null
  created_at: string
}

export interface PublicationInput {
  id?: string
  client_id: string | null
  production_id?: string | null
  instagram_username?: string | null
  instagram_account_id?: string | null
  platform?: "instagram" | "tiktok"
  tiktok_account_id?: string | null
  format: PublicationFormat
  title: string
  caption?: string | null
  media: PublicationMedia[]
  cover_url?: string | null
  status: PublicationStatus
  scheduled_at?: string | null
  post_url?: string | null
  notes?: string | null
  options?: PublicationOptions | null
}

const NO_OPTIONS_COLUMN = "Para usar collab e marcação, falta rodar scripts/add-publications-options.sql no Supabase."

export interface ReadyProduction {
  id: string
  title: string
  client_id: string
  client_name: string
  caption: string
  media: PublicationMedia[]
  cover_url: string | null
  post_date: string | null
  type: string
  already_queued: boolean
}

type Result = { ok: boolean; error?: string }

export async function getPublications(): Promise<{ items: Publication[]; error?: string }> {
  const supabase = await createClient()
  const [pubRes, clientsRes] = await Promise.all([
    supabase.from("publications").select("*")
      .order("scheduled_at", { ascending: true, nullsFirst: false })
      .order("created_at", { ascending: false }),
    supabase.from("clients").select("id, name"),
  ])
  if (pubRes.error) return { items: [], error: pubRes.error.message }

  const names = new Map<string, string>((clientsRes.data || []).map((c: any) => [c.id, c.name]))
  const items = ((pubRes.data || []) as any[]).map((p) => ({
    ...p,
    media: Array.isArray(p.media) ? p.media : [],
    client_name: p.client_id ? names.get(p.client_id) ?? null : null,
  })) as Publication[]
  return { items }
}

export async function savePublication(input: PublicationInput): Promise<Result & { id?: string }> {
  const supabase = await createClient()

  if (input.status === "agendada" && !input.scheduled_at) {
    return { ok: false, error: "Escolha a data e hora para agendar." }
  }
  if ((input.status === "pronta" || input.status === "agendada") && input.media.length === 0) {
    return { ok: false, error: "Adicione o vídeo/imagem antes de marcar como pronta ou agendada." }
  }

  let hadOptions = false
  let hadPlatform = false
  if (input.id) {
    const { data } = await supabase.from("publications").select("*").eq("id", input.id).maybeSingle()
    if (data?.status === "publicando") return { ok: false, error: "Esta publicação está sendo enviada agora. Aguarde terminar." }
    hadOptions = !!data?.options
    hadPlatform = data?.platform === "tiktok"
  }
  const id = input.id || crypto.randomUUID()

  const payload: Record<string, unknown> = {
    client_id: input.client_id || null,
    production_id: input.production_id || null,
    instagram_username: input.instagram_username || null,
    instagram_account_id: input.instagram_account_id || null,
    format: input.format,
    ...(input.platform === "tiktok" || hadPlatform
      ? { platform: input.platform || "instagram", tiktok_account_id: input.platform === "tiktok" ? input.tiktok_account_id || null : null }
      : {}),
    title: input.title,
    caption: input.caption ?? null,
    media: input.media,
    cover_url: input.cover_url || null,
    status: input.status,
    scheduled_at: input.scheduled_at || null,
    post_url: input.post_url || null,
    notes: input.notes ?? null,
    error_message: input.status === "falhou" ? undefined : null,
    updated_at: new Date().toISOString(),
  }
  // A coluna só é tocada quando há o que gravar ou apagar
  const hasOptions = !!(input.options?.collaborators?.length || input.options?.user_tags?.length || (input.platform === "tiktok" && input.options?.tiktok))
  if (hasOptions) payload.options = input.platform === "tiktok" ? { tiktok: input.options?.tiktok } : input.options
  else if (hadOptions) payload.options = null
  if (input.status === "publicada") payload.published_at = new Date().toISOString()
  Object.keys(payload).forEach((k) => payload[k] === undefined && delete payload[k])

  if (input.status === "agendada") {
    const signed = sign({ ...input, id })
    if ("error" in signed) return { ok: false, error: signed.error }
    payload.signature = signed.signature
    payload.publish_state = null
  }

  const { error } = input.id
    ? await supabase.from("publications").update(payload).eq("id", input.id)
    : await supabase.from("publications").insert({ ...payload, id })
  if (!error) return { ok: true, id }
  return {
    ok: false,
    error: /platform|tiktok_account_id/i.test(error.message)
      ? "Para publicar no TikTok, falta rodar scripts/add-tiktok.sql no Supabase."
      : /'options' column|column .*options/i.test(error.message) ? NO_OPTIONS_COLUMN : error.message,
  }
}

// Confere se dá para publicar e assina o agendamento
function sign(p: PublicationInput & { id: string }): { signature: string } | { error: string } {
  const invalid = p.platform === "tiktok" ? validateForTikTok(p) : validateForInstagram(p)
  if (invalid) return { error: invalid }
  try {
    const signature = signPublication({
      id: p.id, client_id: p.client_id || null, instagram_account_id: p.instagram_account_id || null,
      platform: p.platform === "tiktok" ? "tiktok" : undefined,
      tiktok_account_id: p.platform === "tiktok" ? p.tiktok_account_id || null : undefined,
      format: p.format, caption: p.caption ?? null, media: p.media, cover_url: p.cover_url || null,
      scheduled_at: p.scheduled_at || null, options: p.options || null,
    }, publishingSecret())
    return { signature }
  } catch (e: any) {
    return { error: e.message }
  }
}

export async function setPublicationStatus(
  id: string,
  status: PublicationStatus,
  extra?: { post_url?: string | null },
): Promise<Result> {
  const supabase = await createClient()
  const payload: Record<string, unknown> = { status, updated_at: new Date().toISOString() }
  if (status === "publicada") payload.published_at = new Date().toISOString()
  if (status !== "falhou") payload.error_message = null
  if (extra?.post_url !== undefined) payload.post_url = extra.post_url

  const { data: row } = await supabase.from("publications").select("*").eq("id", id).maybeSingle()
  if (row?.status === "publicando") return { ok: false, error: "Esta publicação está sendo enviada agora. Aguarde terminar." }
  if (status === "agendada") {
    if (!row?.scheduled_at) return { ok: false, error: "Escolha a data e hora para agendar." }
    const signed = sign(row)
    if ("error" in signed) return { ok: false, error: signed.error }
    payload.signature = signed.signature
    payload.publish_state = null
  }
  const { error } = await supabase.from("publications").update(payload).eq("id", id)
  return error ? { ok: false, error: error.message } : { ok: true }
}

export async function deletePublication(id: string): Promise<Result> {
  const supabase = await createClient()
  const { error } = await supabase.from("publications").delete().eq("id", id)
  return error ? { ok: false, error: error.message } : { ok: true }
}

// Publica já: agenda para agora e dispara a primeira rodada (vídeo termina nas rodadas seguintes)
export async function publishNow(id: string): Promise<Result> {
  const supabase = await createClient()
  const { data: row } = await supabase.from("publications").select("*").eq("id", id).maybeSingle()
  if (!row) return { ok: false, error: "Publicação não encontrada." }
  if (row.status === "publicando" || row.status === "publicada") return { ok: false, error: "Ela já foi enviada ou está sendo enviada." }

  const scheduled_at = new Date().toISOString()
  const signed = sign({ ...row, scheduled_at })
  if ("error" in signed) return { ok: false, error: signed.error }
  const { error } = await supabase.from("publications").update({
    status: "agendada", scheduled_at, signature: signed.signature, publish_state: null,
    error_message: null, updated_at: scheduled_at,
  }).eq("id", id)
  if (error) return { ok: false, error: error.message }

  try {
    await runPublishingTick(id)
  } catch (e: any) {
    return { ok: false, error: e.message }
  }
  const { data: after } = await supabase.from("publications").select("status, error_message").eq("id", id).maybeSingle()
  return after?.status === "falhou" ? { ok: false, error: after.error_message || "Falha ao publicar" } : { ok: true }
}

// Estado real da ligação com o Instagram, para o aviso da tela
export async function getPublishingStatus(): Promise<{ ready: boolean; message: string }> {
  const supabase = await createClient()
  const columns = await supabase.from("publications").select("signature, publish_state").limit(1)
  if (columns.error) return { ready: false, message: "Falta rodar scripts/add-publications-instagram-publishing.sql no Supabase." }
  try {
    const res = await graphViaN8n("GET", "me/permissions", {})
    const granted = (res.data || []).some((p: any) => p.permission === "instagram_content_publish" && p.status === "granted")
    return granted
      ? { ready: true, message: "Instagram conectado. O que estiver agendado é publicado sozinho no horário." }
      : { ready: false, message: "O acesso do Meta no n8n não tem a permissão instagram_content_publish." }
  } catch (e: any) {
    return { ready: false, message: e.message }
  }
}

// Produções aprovadas que podem virar publicação (já têm vídeo/arte, legenda e data).
export async function getReadyProductions(): Promise<ReadyProduction[]> {
  const supabase = await createClient()
  const [productions, queued] = await Promise.all([
    getProductions().catch(() => []),
    supabase.from("publications").select("production_id").not("production_id", "is", null),
  ])
  const queuedIds = new Set<string>((queued.data || []).map((r: any) => r.production_id))

  return productions
    // "Aprovado" (cliente aprovou) e "Programado" (pronto para postar) no fluxo da Produção
    .filter((p) => p.status === "Aprovado" || p.status === "Programado")
    .map((p) => ({
      id: p.id,
      title: p.title || `${p.type} · ${p.client_name ?? ""}`.trim(),
      client_id: p.client_id,
      client_name: p.client_name ?? "",
      caption: p.caption || "",
      media: (p.files || []).map((f) => ({
        url: f.url,
        name: f.filename,
        type: (f.file_type || "").startsWith("image") ? "image" : "video",
      })) as PublicationMedia[],
      cover_url: p.cover_url ?? null,
      post_date: p.post_date ?? null,
      type: p.type,
      already_queued: queuedIds.has(p.id),
    }))
}

export async function getClientInstagramAccounts(
  clientId: string,
): Promise<{ username: string; account_id: string }[]> {
  const supabase = await createClient()
  const { data } = await supabase.from("clients").select("instagram_accounts").eq("id", clientId).maybeSingle()
  const list = (data?.instagram_accounts as any[]) || []
  // Alguns clientes têm { account_id } e outros { instagram_account_id } (conexão por login do Meta)
  return list
    .filter((a) => a && a.username)
    .map((a) => ({ username: a.username, account_id: a.account_id || a.instagram_account_id || "" }))
}

export interface ProfileSuggestion {
  username: string
  name?: string | null
}

// @ sugeridos ao marcar ou convidar: já usados em publicações, dos clientes e das contas ligadas
export async function getProfileSuggestions(): Promise<ProfileSuggestion[]> {
  const supabase = await createClient()
  const [used, clients, connected] = await Promise.all([
    supabase.from("publications").select("*").order("created_at", { ascending: false }).limit(200),
    supabase.from("clients").select("name, instagram_accounts"),
    listConnectedInstagram().catch(() => ({ accounts: [] as { username: string | null; name: string | null }[] })),
  ])
  const found = new Map<string, ProfileSuggestion>()
  const add = (raw: unknown, name?: string | null) => {
    const username = String(raw || "").replace(/^@/, "").toLowerCase()
    if (!username) return
    const current = found.get(username)
    if (!current) found.set(username, { username, name: name ?? null })
    else if (!current.name && name) current.name = name
  }
  // os já usados primeiro
  for (const row of (used.data || []) as any[]) {
    for (const u of [...(row.options?.collaborators || []), ...(row.options?.user_tags || [])]) add(u)
  }
  for (const c of (clients.data || []) as any[]) {
    for (const a of (c.instagram_accounts as any[]) || []) add(a?.username, c.name)
  }
  for (const a of connected.accounts) add(a.username, a.name)
  return [...found.values()]
}
