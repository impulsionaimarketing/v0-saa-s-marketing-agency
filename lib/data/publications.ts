"use server"

import { createClient } from "@/lib/supabase/server"
import { getProductions } from "@/lib/data/productions"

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
  created_at: string
}

export interface PublicationInput {
  id?: string
  client_id: string | null
  production_id?: string | null
  instagram_username?: string | null
  instagram_account_id?: string | null
  format: PublicationFormat
  title: string
  caption?: string | null
  media: PublicationMedia[]
  cover_url?: string | null
  status: PublicationStatus
  scheduled_at?: string | null
  post_url?: string | null
  notes?: string | null
}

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

  const payload: Record<string, unknown> = {
    client_id: input.client_id || null,
    production_id: input.production_id || null,
    instagram_username: input.instagram_username || null,
    instagram_account_id: input.instagram_account_id || null,
    format: input.format,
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
  if (input.status === "publicada") payload.published_at = new Date().toISOString()
  Object.keys(payload).forEach((k) => payload[k] === undefined && delete payload[k])

  if (input.id) {
    const { error } = await supabase.from("publications").update(payload).eq("id", input.id)
    return error ? { ok: false, error: error.message } : { ok: true, id: input.id }
  }
  const { data, error } = await supabase.from("publications").insert(payload).select("id").single()
  return error ? { ok: false, error: error.message } : { ok: true, id: data?.id }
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
  const { error } = await supabase.from("publications").update(payload).eq("id", id)
  return error ? { ok: false, error: error.message } : { ok: true }
}

export async function deletePublication(id: string): Promise<Result> {
  const supabase = await createClient()
  const { error } = await supabase.from("publications").delete().eq("id", id)
  return error ? { ok: false, error: error.message } : { ok: true }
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
