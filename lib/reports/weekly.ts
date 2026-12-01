import { createClient } from "@/lib/supabase/server"
import { buildReportSnapshot } from "@/lib/data/client-reports"
import type { FollowersSummary, InstagramInput } from "@/lib/reports/followers"

// Relatório semanal: segunda a domingo da semana que acabou de fechar (fuso de Santa Luz/BA).
// Gera um rascunho por cliente ativo que teve anúncios ou seguidores medidos na semana.
// Roda de novo sem duplicar: se o cliente já tem relatório desse período, pula.

const DAY = 86400000
const fmtBR = (v: string) => v.split("-").reverse().join("/")

// "Hoje" no fuso America/Bahia como yyyy-mm-dd
function todayInBahia(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bahia" }).format(new Date())
}

export function lastClosedWeek(reference = todayInBahia()): { start: string; end: string } {
  const today = new Date(reference + "T00:00:00Z")
  const dow = (today.getUTCDay() + 6) % 7 // segunda = 0 ... domingo = 6
  const thisMonday = new Date(today.getTime() - dow * DAY)
  const start = new Date(thisMonday.getTime() - 7 * DAY)
  const end = new Date(thisMonday.getTime() - 1 * DAY)
  return { start: start.toISOString().slice(0, 10), end: end.toISOString().slice(0, 10) }
}

export interface WeeklyResult {
  period: { start: string; end: string }
  created: { client_id: string; client_name: string; report_id: string; token: string }[]
  skipped: { client_name: string; reason: string }[]
}

export async function generateWeeklyReports(instagram: InstagramInput[] = []): Promise<WeeklyResult> {
  const period = lastClosedWeek()
  const supabase = await createClient()

  const { data: clients, error } = await supabase
    .from("clients")
    .select("id, name")
    .eq("contract_status", "Ativo")
  if (error) throw new Error("Erro ao buscar clientes: " + error.message)

  const { data: existing } = await supabase
    .from("client_reports")
    .select("client_id")
    .eq("period_start", period.start)
    .eq("period_end", period.end)
  const already = new Set((existing || []).map((r: any) => r.client_id))

  const result: WeeklyResult = { period, created: [], skipped: [] }
  const title = `Relatório semanal — ${fmtBR(period.start)} a ${fmtBR(period.end)}`

  for (const c of clients || []) {
    if (already.has(c.id)) {
      result.skipped.push({ client_name: c.name, reason: "já existe relatório desta semana" })
      continue
    }
    try {
      // Se o n8n já mandou os seguidores deste cliente, não consulta de novo
      const snap = await buildReportSnapshot(c.id, period.start, period.end, {
        skipInstagram: instagram.some((a) => a.client_id === c.id),
      })
      const dayBefore = new Date(new Date(period.start + "T00:00:00Z").getTime() - DAY).toISOString().slice(0, 10)
      const followers: FollowersSummary[] = instagram
        .filter((a) => a.client_id === c.id && Number.isFinite(a.followers))
        .map((a) => ({
          username: a.username,
          followers: a.followers,
          previous: a.followers - (Number(a.gained) || 0),
          previous_date: dayBefore,
        }))
      if (followers.length) {
        snap.instagram = followers
        delete snap.instagram_note
      }
      const hasAds = snap.total.current.spend > 0 || snap.total.current.impressions > 0
      if (!hasAds && !(snap.instagram && snap.instagram.length)) {
        result.skipped.push({ client_name: c.name, reason: "sem anúncios nem seguidores na semana" })
        continue
      }
      const { data: report, error: insertError } = await supabase
        .from("client_reports")
        .insert({ client_id: c.id, title, period_start: period.start, period_end: period.end, snapshot: snap })
        .select("id, token")
        .single()
      if (insertError || !report) throw new Error(insertError?.message || "não foi possível salvar")
      result.created.push({ client_id: c.id, client_name: c.name, report_id: report.id, token: report.token })
    } catch (e) {
      result.skipped.push({ client_name: c.name, reason: "erro: " + (e instanceof Error ? e.message : String(e)) })
    }
  }
  return result
}
