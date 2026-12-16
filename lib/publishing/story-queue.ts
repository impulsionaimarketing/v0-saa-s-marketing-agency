// Stories Automáticos saem pelo mesmo envio da tela Publicações: cada agendamento ativo
// mantém UMA publicação assinada na fila; quando ela sai (ou falha), entra a próxima.
// Só roda no servidor. Não marcar com "use server": estas funções assinam envios.

import { createClient } from "@/lib/supabase/server"
import { computeNextExecution } from "@/lib/stories/schedule-utils"
import { signPublication, validateForInstagram, type EnginePublication } from "./engine"

const TAG = "story:"
// Automação por pasta: notes = "folder:<automação>:<mídia>"
const FOLDER_TAG = "folder:"

const scheduleIdOf = (row: { notes?: string | null }) =>
  row.notes?.startsWith(TAG) ? row.notes.slice(TAG.length) : null

function folderRefOf(row: { notes?: string | null }) {
  if (!row.notes?.startsWith(FOLDER_TAG)) return null
  const [automationId, contentId] = row.notes.slice(FOLDER_TAG.length).split(":")
  return { automationId, contentId }
}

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

async function loadAutomation(id: string) {
  const supabase = await createClient()
  const { data } = await supabase
    .from("story_automations")
    .select("*, clients:company_id (instagram_accounts)")
    .eq("id", id)
    .maybeSingle()
  return data as any
}

/** Mídias que a automação pode publicar, na ordem definida na tela. */
async function folderContents(a: any) {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from("story_contents")
    .select("*")
    .eq("company_id", a.company_id)
    .eq("folder_id", a.folder_id)
  if (error) throw new Error(error.message)
  return ((data || []) as any[])
    .filter((c) => c.is_active !== false && c.file_url)
    .sort((x, y) => (x.position ?? 0) - (y.position ?? 0) || String(x.created_at).localeCompare(String(y.created_at)))
}

// Só imagem JPG entra (o Instagram recusa PNG); vídeo entra sempre
const sendable = (c: any) => c.type === "video" || /\.jpe?g(\?|$)/i.test(c.file_url)

/** As próximas mídias da pasta: em sequência a partir da última enviada, ou sorteadas. */
export function pickContents<T extends { id: string }>(
  list: T[],
  mode: string,
  lastId: string | null,
  count: number,
  random: () => number = Math.random,
): T[] {
  const total = Math.min(Math.max(count, 1), list.length)
  if (mode === "sequential") {
    const start = list.findIndex((c) => c.id === lastId) + 1
    return Array.from({ length: total }, (_, i) => list[(start + i) % list.length])
  }
  // aleatória, sem repetir a última quando há outra opção
  const pool = list.length > total ? list.filter((c) => c.id !== lastId) : [...list]
  return Array.from({ length: total }, () => pool.splice(Math.floor(random() * pool.length), 1)[0])
}

function nextFolderExecution(a: any, after: Date): string | null {
  // "A cada X dias" conta do último envio; sem envio ainda, sai no próximo horário
  const interval = a.frequency_type === "interval" && a.last_execution
  const anchor = new Date((interval ? new Date(a.last_execution) : after).getTime() - 3 * 3600 * 1000)
  return computeNextExecution(
    {
      frequency_type: a.frequency_type === "interval" && !interval ? "daily" : a.frequency_type,
      interval_days: a.frequency_value,
      weekdays: a.weekdays,
      execution_time: a.execution_time,
      start_date: anchor.toISOString().slice(0, 10),
      execution_mode: "sequential",
    },
    after,
  )
}

/** Põe na fila o próximo envio (ou os próximos, pelo limite diário) da pasta. */
export async function queueFolder(automationId: string, after: Date = new Date()): Promise<string | null> {
  const a = await loadAutomation(automationId)
  if (!a || !a.enabled || !a.folder_id) return null

  const supabase = await createClient()
  const pending = await supabase
    .from("publications")
    .select("id")
    .like("notes", `${FOLDER_TAG}${automationId}:%`)
    .in("status", ["agendada", "publicando"])
  if (pending.error) return pending.error.message
  if (pending.data?.length) return null

  const accounts = ((a.clients?.instagram_accounts as any[]) || [])
    .filter((x) => x && x.username)
    .map((x) => ({ username: x.username as string, id: (x.account_id || x.instagram_account_id || "") as string }))
  const account = a.instagram_account_id
    ? accounts.find((x) => x.id === a.instagram_account_id)
    : accounts.length === 1 ? accounts[0] : undefined
  if (!account) {
    return accounts.length
      ? "Escolha a conta de Instagram na programação desta pasta."
      : "Este cliente não tem conta de Instagram conectada no cadastro."
  }

  const all = await folderContents(a)
  if (!all.length) return "A pasta não tem nenhuma mídia ativa."
  const usable = all.filter(sendable)
  if (!usable.length) return "As imagens desta pasta não são JPG. Envie de novo por aqui."

  const scheduled_at = nextFolderExecution(a, after)
  if (!scheduled_at) return "Escolha ao menos um dia da semana."

  for (const content of pickContents(usable, a.publish_mode, a.last_content_id, a.daily_limit || 1)) {
    const problem = await insertPublication(
      {
        client_id: a.company_id,
        instagram_account_id: account.id || null,
        format: "story",
        caption: null,
        media: [{ url: content.file_url, type: content.type }],
        cover_url: null,
        scheduled_at,
      },
      {
        instagram_username: account.username,
        title: content.name || content.caption || "Story automático",
        notes: `${FOLDER_TAG}${automationId}:${content.id}`,
      },
    )
    if (problem) return problem
  }
  await supabase.from("story_automations").update({ next_execution: scheduled_at }).eq("id", automationId)
  return null
}

export async function unqueueFolder(automationId: string) {
  const supabase = await createClient()
  await supabase
    .from("publications")
    .delete()
    .like("notes", `${FOLDER_TAG}${automationId}:%`)
    .eq("status", "agendada")
}

export async function unqueueStory(scheduleId: string) {
  const supabase = await createClient()
  await supabase.from("publications").delete().eq("notes", TAG + scheduleId).eq("status", "agendada")
}

/** O agendamento que gerou esta publicação foi pausado ou excluído? */
export async function isStoryCancelled(row: { notes?: string | null }): Promise<boolean> {
  const folder = folderRefOf(row)
  if (folder) return isFolderStoryCancelled(folder.automationId, folder.contentId)
  const id = scheduleIdOf(row)
  if (!id) return false
  const supabase = await createClient()
  const { data, error } = await supabase.from("story_schedules").select("status").eq("id", id).maybeSingle()
  return !error && data?.status !== "scheduled"
}

// Automação pausada/excluída, ou mídia apagada, desativada ou tirada da pasta
async function isFolderStoryCancelled(automationId: string, contentId: string) {
  const supabase = await createClient()
  const automation = await supabase.from("story_automations").select("enabled, folder_id").eq("id", automationId).maybeSingle()
  if (automation.error) return false
  if (!automation.data?.enabled) return true
  const content = await supabase.from("story_contents").select("*").eq("id", contentId).maybeSingle()
  if (content.error) return false
  return !content.data || content.data.is_active === false || content.data.folder_id !== automation.data.folder_id
}

async function followUpFolder(
  row: { id: string; scheduled_at: string | null },
  { automationId, contentId }: { automationId: string; contentId: string },
) {
  const a = await loadAutomation(automationId)
  if (!a) return
  const supabase = await createClient()
  const { data: sent } = await supabase
    .from("publications")
    .select("status, external_id, published_at, error_message")
    .eq("id", row.id)
    .maybeSingle()
  const published = sent?.status === "publicada"

  await supabase.from("story_publication_history").insert({
    automation_id: automationId,
    company_id: a.company_id,
    content_id: contentId,
    scheduled_for: row.scheduled_at,
    published_at: published ? sent?.published_at : null,
    status: published ? "published" : "failed",
    instagram_story_id: sent?.external_id ?? null,
    error_message: sent?.error_message ?? null,
  })
  await supabase
    .from("story_automations")
    .update({ last_content_id: contentId, ...(published ? { last_execution: new Date().toISOString() } : {}) })
    .eq("id", automationId)

  // Com o envio já concluído, a fila só recebe o próximo lote quando o atual acabar
  const planned = row.scheduled_at ? new Date(row.scheduled_at).getTime() : 0
  const problem = await queueFolder(automationId, new Date(Math.max(Date.now(), planned)))
  if (problem) console.error("[stories] próximo envio da pasta não entrou na fila:", problem)
}

/** Depois que um story saiu (ou falhou): registra no histórico e põe o próximo na fila. */
export async function followUpStory(row: { id: string; notes?: string | null; scheduled_at: string | null }) {
  const scheduleId = scheduleIdOf(row)
  const folder = folderRefOf(row)
  if (!scheduleId && !folder) return
  try {
    if (folder) return await followUpFolder(row, folder)
    if (!scheduleId) return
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
