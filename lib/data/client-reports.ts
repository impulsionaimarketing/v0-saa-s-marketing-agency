"use server"

import { createClient } from "@/lib/supabase/server"
import type { FollowersSummary } from "@/lib/reports/followers"
import { METRICS, addEvents } from "@/lib/ads/events"
import { fetchInstagramFollowers } from "@/lib/reports/instagram-live"

// Relatório de tráfego por cliente: resumo do período + comparativo com o período anterior.
// Os números são congelados (snapshot) na geração, para o relatório enviado não mudar depois.

export interface ReportTotals {
  spend: number
  impressions: number
  clicks: number
  reach: number
  results: number
  conversion_value: number
  ctr: number
  cpc: number
  cpm: number
  cost_per_result: number
  roas: number
}

export interface PlatformSummary {
  platform: "meta" | "google"
  current: ReportTotals
  previous: ReportTotals
}

export interface ReportEvent {
  key: string
  label: string
  group?: string           // conversao | engajamento | video
  current: number
  previous: number
  cost: number | null      // investimento do período ÷ eventos (custo por evento)
}

export interface ReportSnapshot {
  client_name: string
  campaign_type: string | null       // Mensagem | Venda | Alcance
  result_label: string               // "conversas", "compras", "alcance"...
  period: { start: string; end: string }
  previous_period: { start: string; end: string }
  total: { current: ReportTotals; previous: ReportTotals }
  platforms: PlatformSummary[]
  hidden?: string[]                    // itens que o cliente NÃO vê (m:métrica, e:evento, s:seção)
  events?: ReportEvent[]               // outros eventos da semana (leads, compras, conversas, carrinho...)
  instagram_note?: string              // por que os seguidores não entraram (só para a equipe; o cliente não vê)
  instagram?: FollowersSummary[]      // seguidores (só contas com leitura no período)
  generated_at: string
}

export interface ClientReport {
  id: string
  client_id: string
  client_name?: string
  whatsapp_group_name?: string | null   // grupo do cliente no WhatsApp (null: sem grupo cadastrado)
  title: string
  period_start: string
  period_end: string
  status: "rascunho" | "enviado" | "visualizado"
  token: string
  snapshot: ReportSnapshot
  created_at: string
  sent_at: string | null
  viewed_at: string | null
}

const DAY = 86400000

function toDate(value: string): Date {
  return new Date(value + "T00:00:00Z")
}
function fmt(d: Date): string {
  return d.toISOString().slice(0, 10)
}

function emptyTotals(): ReportTotals {
  return {
    spend: 0, impressions: 0, clicks: 0, reach: 0, results: 0, conversion_value: 0,
    ctr: 0, cpc: 0, cpm: 0, cost_per_result: 0, roas: 0,
  }
}

function finishTotals(t: ReportTotals): ReportTotals {
  return {
    ...t,
    ctr: t.impressions > 0 ? (t.clicks / t.impressions) * 100 : 0,
    cpc: t.clicks > 0 ? t.spend / t.clicks : 0,
    cpm: t.impressions > 0 ? (t.spend / t.impressions) * 1000 : 0,
    cost_per_result: t.results > 0 ? t.spend / t.results : 0,
    roas: t.spend > 0 ? t.conversion_value / t.spend : 0,
  }
}

const ROW_BASE =
  "platform, spend, impressions, clicks, link_clicks, reach, results, result_type, conversion_value, raw"
const ROW_EXTRA = ", outbound_clicks, thruplays, video_p25, video_p50, video_p75, video_p100"

async function fetchRows(clientId: string, start: string, end: string) {
  const supabase = await createClient()
  const pageSize = 1000
  const all: any[] = []
  let columns = ROW_BASE + ROW_EXTRA
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await supabase
      .from("ads_insights_daily")
      .select(columns)
      .eq("client_id", clientId)
      .gte("report_date", start)
      .lte("report_date", end)
      .range(from, from + pageSize - 1)
    if (error && columns !== ROW_BASE && /column/i.test(error.message || "")) {
      columns = ROW_BASE // SQL das métricas novas ainda não rodou
      from -= pageSize
      continue
    }
    if (error) throw new Error("Erro ao buscar dados de anúncios")
    all.push(...(data || []))
    if (!data || data.length < pageSize) break
  }
  return all
}

function summarize(rows: any[]) {
  const total = emptyTotals()
  const byPlatform: Record<string, ReportTotals> = {}
  for (const r of rows) {
    const p = (byPlatform[r.platform] ||= emptyTotals())
    for (const t of [total, p]) {
      t.spend += Number(r.spend) || 0
      t.impressions += Number(r.impressions) || 0
      // Cliques no link (como no Gerenciador); sem esse dado usa todos os cliques. Alcance não é somado: não é aditivo.
      t.clicks += Number(r.link_clicks ?? r.clicks) || 0
      t.results += Number(r.results) || 0
      t.conversion_value += Number(r.conversion_value) || 0
    }
  }
  return {
    total: finishTotals(total),
    byPlatform: Object.fromEntries(Object.entries(byPlatform).map(([k, v]) => [k, finishTotals(v)])),
  }
}

const RESULT_LABEL: Record<string, string> = { Mensagem: "conversas", Venda: "compras", Lead: "leads", Alcance: "alcance" }

// Todas as métricas do catálogo compartilhado (lib/ads/events.ts) ficam disponíveis no relatório.
// Conversões aparecem por padrão; engajamento e vídeo entram escondidos e o usuário marca o que quer mostrar.
const EVENTS = METRICS
// Custo por evento só faz sentido para estes (não para "vídeo assistido 25%", por exemplo)
const COST_KEYS = new Set(["leads", "messages", "purchases", "add_to_cart", "checkout", "video_views", "thruplays"])
// O evento que já é o "resultado" principal do cliente não se repete na lista
const MAIN_EVENT: Record<string, string> = { Mensagem: "messages", Venda: "purchases", Lead: "leads" }

function sumEvents(rows: any[]): Record<string, number> {
  const out: Record<string, number> = {}
  for (const r of rows) addEvents(out, r)
  return out
}

export async function buildReportSnapshot(
  clientId: string,
  start: string,
  end: string,
  opts?: { skipInstagram?: boolean },
): Promise<ReportSnapshot> {
  const supabase = await createClient()
  const { data: client, error } = await supabase
    .from("clients")
    .select("name, campaign_type")
    .eq("id", clientId)
    .single()
  if (error || !client) throw new Error("Cliente não encontrado")

  // Período anterior: mesma duração, imediatamente antes
  const days = Math.round((toDate(end).getTime() - toDate(start).getTime()) / DAY) + 1
  const prevEnd = new Date(toDate(start).getTime() - DAY)
  const prevStart = new Date(prevEnd.getTime() - (days - 1) * DAY)

  const [currentRows, previousRows] = await Promise.all([
    fetchRows(clientId, start, end),
    fetchRows(clientId, fmt(prevStart), fmt(prevEnd)),
  ])
  // Seguidores do Instagram (consulta ao n8n; se falhar, o relatório sai sem a seção)
  const igResult = opts?.skipInstagram ? { followers: [] as FollowersSummary[], note: undefined } : await fetchInstagramFollowers(clientId, start, end)
  const instagram = igResult.followers
  const curEvents = sumEvents(currentRows)
  const prevEvents = sumEvents(previousRows)
  const mainEvent = MAIN_EVENT[client.campaign_type as string]
  const cur = summarize(currentRows)
  const prev = summarize(previousRows)

  const platforms: PlatformSummary[] = (["meta", "google"] as const)
    .filter((p) => cur.byPlatform[p] || prev.byPlatform[p])
    .map((p) => ({
      platform: p,
      current: cur.byPlatform[p] || finishTotals(emptyTotals()),
      previous: prev.byPlatform[p] || finishTotals(emptyTotals()),
    }))

  const events: ReportEvent[] = EVENTS.filter(
    (e) => e.key !== mainEvent && ((curEvents[e.key] || 0) > 0 || (prevEvents[e.key] || 0) > 0),
  ).map((e) => ({
    key: e.key,
    label: e.label,
    group: e.group,
    current: curEvents[e.key] || 0,
    previous: prevEvents[e.key] || 0,
    cost: COST_KEYS.has(e.key) && (curEvents[e.key] || 0) > 0 ? cur.total.spend / curEvents[e.key] : null,
  }))

  return {
    client_name: client.name,
    campaign_type: client.campaign_type ?? null,
    result_label: RESULT_LABEL[client.campaign_type as string] || "resultados",
    period: { start, end },
    previous_period: { start: fmt(prevStart), end: fmt(prevEnd) },
    total: { current: cur.total, previous: prev.total },
    platforms,
    ...(instagram.length ? { instagram } : igResult.note ? { instagram_note: igResult.note } : {}),
    events,
    hidden: events.filter((e) => e.group !== "conversao").map((e) => `e:${e.key}`),
    generated_at: new Date().toISOString(),
  }
}

export async function createClientReport(data: {
  clientId: string
  start: string
  end: string
  title?: string
}): Promise<ClientReport> {
  const snapshot = await buildReportSnapshot(data.clientId, data.start, data.end)
  const supabase = await createClient()
  const fmtBR = (v: string) => v.split("-").reverse().join("/")

  const { data: result, error } = await supabase
    .from("client_reports")
    .insert({
      client_id: data.clientId,
      title: data.title?.trim() || `Relatório de tráfego — ${fmtBR(data.start)} a ${fmtBR(data.end)}`,
      period_start: data.start,
      period_end: data.end,
      snapshot,
    })
    .select("*")
    .single()

  if (error || !result) {
    console.error("[v0] Error creating report:", error)
    throw new Error(error?.message || "Não foi possível criar o relatório")
  }
  return { ...(result as ClientReport), client_name: snapshot.client_name }
}

export async function getClientReports(): Promise<ClientReport[]> {
  try {
    const supabase = await createClient()
    const { data, error } = await supabase
      .from("client_reports")
      .select("*, clients:client_id (name, whatsapp_group_name, whatsapp_group_id)")
      .order("created_at", { ascending: false })
    if (error) {
      console.error("[v0] Error fetching reports:", error)
      return []
    }
    return (data || []).map((r: any) => {
      const { clients, ...rest } = r
      return {
        ...rest,
        client_name: clients?.name ?? r.snapshot?.client_name,
        // só informa se há grupo (o id do grupo não sai do servidor)
        whatsapp_group_name: clients?.whatsapp_group_id ? clients.whatsapp_group_name || 'Grupo do WhatsApp' : null,
      }
    })
  } catch (error) {
    console.error("[v0] Error fetching reports:", error)
    return []
  }
}

export async function getClientReportById(id: string): Promise<ClientReport | null> {
  const supabase = await createClient()
  const { data, error } = await supabase.from("client_reports").select("*").eq("id", id).maybeSingle()
  if (error || !data) return null
  return { ...(data as ClientReport), client_name: (data as any).snapshot?.client_name }
}

// Abertura pelo link do cliente: devolve o relatório e marca como visualizado
export async function getClientReportByToken(token: string): Promise<ClientReport | null> {
  const supabase = await createClient()
  const { data, error } = await supabase.from("client_reports").select("*").eq("token", token).maybeSingle()
  if (error || !data) return null
  if (data.status === "enviado") {
    await supabase
      .from("client_reports")
      .update({ status: "visualizado", viewed_at: new Date().toISOString() })
      .eq("id", data.id)
  }
  return { ...(data as ClientReport), client_name: (data as any).snapshot?.client_name }
}

// Escolhe o que aparece no relatório do cliente. Só enquanto for rascunho: depois de enviado fica como o cliente viu.
export async function setReportHidden(id: string, hidden: string[]): Promise<void> {
  const clean = Array.from(new Set(hidden.filter((k) => /^[a-z]:[A-Za-z0-9_.@-]{1,60}$/.test(k)))).slice(0, 80)
  const supabase = await createClient()
  const { data, error } = await supabase.from("client_reports").select("status, snapshot").eq("id", id).maybeSingle()
  if (error || !data) throw new Error("Relatório não encontrado")
  if (data.status !== "rascunho") throw new Error("Este relatório já foi enviado e não pode mais ser alterado")
  const { error: updateError } = await supabase
    .from("client_reports")
    .update({ snapshot: { ...data.snapshot, hidden: clean } })
    .eq("id", id)
    .eq("status", "rascunho")
  if (updateError) throw new Error(updateError.message)
}

export async function markReportSent(id: string): Promise<void> {
  const supabase = await createClient()
  const { error } = await supabase
    .from("client_reports")
    .update({ status: "enviado", sent_at: new Date().toISOString() })
    .eq("id", id)
    .eq("status", "rascunho")
  if (error) throw new Error(error.message)
}

// Apaga vários relatórios de uma vez (até 100). Devolve quantos foram apagados.
export async function deleteClientReports(ids: string[]): Promise<number> {
  const clean = Array.from(new Set((ids || []).filter((id) => /^[0-9a-fA-F-]{36}$/.test(id)))).slice(0, 100)
  if (!clean.length) throw new Error("Nenhum relatório escolhido")
  const supabase = await createClient()
  const { data, error } = await supabase.from("client_reports").delete().in("id", clean).select("id")
  if (error) throw new Error(error.message)
  return (data || []).length
}

export async function deleteClientReport(id: string): Promise<void> {
  const supabase = await createClient()
  const { error } = await supabase.from("client_reports").delete().eq("id", id)
  if (error) throw new Error(error.message)
}
