// Stories Automáticos saem pelo mesmo envio da tela Publicações: cada agendamento ativo
// mantém UMA publicação assinada na fila; quando ela sai (ou falha), entra a próxima.
// Só roda no servidor. Não marcar com "use server": estas funções assinam envios.

import { createClient } from "@/lib/supabase/server"
import { computeNextExecution } from "@/lib/stories/schedule-utils"
import { signPublication, validateForInstagram, type EnginePublication } from "./engine"

const TAG = "story:"

const scheduleIdOf = (row: { notes?: string | null }) =>
  row.notes?.startsWith(TAG) ? row.notes.slice(TAG.length) : null

async function loadSchedule(id: string) {
  const supabase = await createClient()
  const { data } = await supabase
    .from("story_schedules")
    .select("*, story_contents:content_id (type, file_url, name, caption), clients:company_id (name, instagram_accounts)")
    .eq("id", id)
    .maybeSingle()
  return data as any
}

async function insertPublication(base: Omit<EnginePublication, "id" | "publish_state">, extra: Record<string, unknown>) {
  const secret = process.env.REPORTS_CRON_SECRET
  if (!secret) return "REPORTS_CRON_SECRET não está configurado no servidor."
  const invalid = validateForInstagram(base)
  if (invalid) return invalid
  const supabase = await createClient()
  const id = crypto.randomUUID()
  const { error } = await supabase.from("publications").insert({
    ...base,
    ...extra,
    id,
    status: "agendada",
    signature: signPublication({ ...base, id }, secret),
  })
  return error ? error.message : null
}

/** Põe na fila o próximo envio do agendamento. Devolve o motivo quando não dá. */
export async function queueStory(scheduleId: string): Promise<string | null> {
  const s = await loadSchedule(scheduleId)
  if (!s || s.status !== "scheduled" || !s.next_execution) return null

  const supabase = await createClient()
  const pending = await supabase
    .from("publications")
    .select("id")
    .eq("notes", TAG + scheduleId)
    .in("status", ["agendada", "publicando"])
  if (pending.error) return pending.error.message
  if (pending.data?.length) return null

  const accounts = ((s.clients?.instagram_accounts as any[]) || []).filter((a) => a && a.username)
  if (accounts.length !== 1) {
    return accounts.length
      ? "Este cliente tem mais de uma conta de Instagram. Agende o story pela tela Publicações."
      : "Este cliente não tem conta de Instagram conectada no cadastro."
  }
  const content = s.story_contents
  if (!content?.file_url) return "A mídia deste agendamento não foi encontrada."

  return insertPublication(
    {
      client_id: s.company_id,
      instagram_account_id: accounts[0].account_id || accounts[0].instagram_account_id || null,
      format: "story",
      caption: null,
      media: [{ url: content.file_url, type: content.type }],
      cover_url: null,
      scheduled_at: s.next_execution,
    },
    {
      instagram_username: accounts[0].username,
      title: content.name || content.caption || "Story automático",
      notes: TAG + scheduleId,
    },
  )
}

export async function unqueueStory(scheduleId: string) {
  const supabase = await createClient()
  await supabase.from("publications").delete().eq("notes", TAG + scheduleId).eq("status", "agendada")
}

/** O agendamento que gerou esta publicação foi pausado ou excluído? */
export async function isStoryCancelled(row: { notes?: string | null }): Promise<boolean> {
  const id = scheduleIdOf(row)
  if (!id) return false
  const supabase = await createClient()
  const { data, error } = await supabase.from("story_schedules").select("status").eq("id", id).maybeSingle()
  return !error && data?.status !== "scheduled"
}

/** Depois que um story saiu (ou falhou): registra no histórico e põe o próximo na fila. */
export async function followUpStory(row: { id: string; notes?: string | null; scheduled_at: string | null }) {
  const scheduleId = scheduleIdOf(row)
  if (!scheduleId) return
  try {
    const s = await loadSchedule(scheduleId)
    if (!s) return
    const supabase = await createClient()
    const { data: sent } = await supabase
      .from("publications")
      .select("status, external_id, published_at, error_message")
      .eq("id", row.id)
      .maybeSingle()
    const published = sent?.status === "publicada"

    await supabase.from("story_publication_history").insert({
      company_id: s.company_id,
      content_id: s.content_id,
      scheduled_for: row.scheduled_at,
      published_at: published ? sent?.published_at : null,
      status: published ? "published" : "failed",
      instagram_story_id: sent?.external_id ?? null,
      error_message: sent?.error_message ?? null,
    })

    // Conta a partir do horário planejado, para "publicar agora" não repetir no mesmo dia
    const planned = s.next_execution ? new Date(s.next_execution).getTime() : 0
    const next = computeNextExecution(s, new Date(Math.max(Date.now(), planned)))
    const nextDay = next && new Date(new Date(next).getTime() - 3 * 3600 * 1000).toISOString().slice(0, 10)
    const finished = !next || (s.end_date && nextDay! > s.end_date)

    await supabase
      .from("story_schedules")
      .update({
        ...(published ? { last_execution: new Date().toISOString() } : {}),
        next_execution: finished ? null : next,
        ...(finished ? { status: "published", enabled: false } : {}),
      })
      .eq("id", scheduleId)
    if (!finished) {
      const problem = await queueStory(scheduleId)
      if (problem) console.error("[stories] próximo envio não entrou na fila:", problem)
    }
  } catch (e) {
    // o story já saiu; um erro aqui não pode derrubar a rodada
    console.error("[stories] falha ao preparar o próximo envio:", e)
  }
}
