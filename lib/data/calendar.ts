"use server"

import { createClient } from "@/lib/supabase/server"
import { getDemands } from "@/lib/data/demands"
import { getProductions } from "@/lib/data/productions"
import { getPayments } from "@/lib/data/payments"

export type CalendarEventType =
  | "publicacao" | "story" | "reuniao" | "prazo"
  | "demanda" | "compromisso" | "data_comemorativa" | "pagamento"

export type CalendarEventStatus =
  | "pendente" | "roteiro" | "arte" | "aprovacao" | "agendado" | "concluido"

// Item exibido no calendário. `source` diz de onde veio:
// "manual" é editável aqui; os demais vêm de outras abas e abrem a aba de origem.
export interface CalendarItem {
  id: string
  source: "manual" | "demanda" | "producao" | "cobranca" | "publicacao"
  title: string
  type: CalendarEventType
  status: CalendarEventStatus
  date: string // ISO
  all_day: boolean
  client_id: string | null
  client_name: string | null
  responsible_id: string | null
  responsible_name: string | null
  link: string | null
  description: string | null
  href: string | null // aba de origem (itens não manuais)
}

export interface CalendarEventInput {
  id?: string
  title: string
  description?: string | null
  type: CalendarEventType
  status: CalendarEventStatus
  starts_at: string
  all_day: boolean
  client_id?: string | null
  responsible_id?: string | null
  link?: string | null
}

// Datas "YYYY-MM-DD" viram meio-dia local para não escorregar de dia por fuso
function dayToIso(d: string): string {
  return /^\d{4}-\d{2}-\d{2}$/.test(d.slice(0, 10)) && d.length <= 10
    ? `${d}T12:00:00-03:00`
    : d
}

export async function getCalendarItems(startIso: string, endIso: string): Promise<CalendarItem[]> {
  const start = new Date(startIso).getTime()
  const end = new Date(endIso).getTime()
  const inRange = (iso: string) => {
    const t = new Date(iso).getTime()
    return t >= start && t < end
  }

  const supabase = await createClient()

  const [manualRes, pubRes, demands, productions, payments, clientsRes, usersRes] = await Promise.all([
    supabase.from("calendar_events").select("*")
      .gte("starts_at", startIso).lt("starts_at", endIso).order("starts_at"),
    // Se a tabela publications ainda não existir, o calendário segue sem ela
    supabase.from("publications").select("*")
      .gte("scheduled_at", startIso).lt("scheduled_at", endIso).order("scheduled_at"),
    getDemands().catch(() => []),
    getProductions().catch(() => []),
    getPayments().catch(() => []),
    supabase.from("clients").select("id, name"),
    supabase.from("users").select("id, name"),
  ])

  if (manualRes.error) throw new Error(manualRes.error.message)

  const clientNames = new Map<string, string>((clientsRes.data || []).map((c: any) => [c.id, c.name]))
  const userNames = new Map<string, string>((usersRes.data || []).map((u: any) => [u.id, u.name]))

  const items: CalendarItem[] = []

  for (const e of (manualRes.data || []) as any[]) {
    items.push({
      id: e.id, source: "manual", title: e.title, type: e.type, status: e.status,
      date: e.starts_at, all_day: e.all_day,
      client_id: e.client_id, client_name: e.client_id ? clientNames.get(e.client_id) ?? null : null,
      responsible_id: e.responsible_id, responsible_name: e.responsible_id ? userNames.get(e.responsible_id) ?? null : null,
      link: e.link, description: e.description, href: null,
    })
  }

  // Publicações da fila. As que vieram de uma produção substituem o item de Produção.
  const pubs = ((pubRes.error ? [] : pubRes.data) || []) as any[]
  const productionIdsInQueue = new Set<string>()
  {
    const { data: all } = await supabase.from("publications").select("production_id").not("production_id", "is", null)
    for (const r of (all || []) as any[]) productionIdsInQueue.add(r.production_id)
  }
  const pubStatus: Record<string, CalendarEventStatus> = {
    rascunho: "pendente", pronta: "aprovacao", agendada: "agendado",
    publicando: "agendado", publicada: "concluido", falhou: "pendente",
  }
  for (const p of pubs) {
    items.push({
      id: `publicacao-${p.id}`, source: "publicacao", title: p.title,
      type: p.format === "story" ? "story" : "publicacao",
      status: pubStatus[p.status] || "pendente",
      date: p.scheduled_at, all_day: false,
      client_id: p.client_id, client_name: p.client_id ? clientNames.get(p.client_id) ?? null : null,
      responsible_id: null, responsible_name: null,
      link: p.post_url,
      description: `${p.format} · ${p.status}${p.instagram_username ? ` · @${String(p.instagram_username).replace(/^@/, "")}` : ""}`,
      href: "/publicacoes",
    })
  }

  for (const d of demands) {
    if (!d.deadline) continue
    const date = dayToIso(d.deadline)
    if (!inRange(date)) continue
    items.push({
      id: `demanda-${d.id}`, source: "demanda", title: d.name, type: "demanda",
      status: d.status === "Publicado" || d.status === "Aprovado" ? "concluido" : "pendente",
      date, all_day: true,
      client_id: d.client_id, client_name: d.client_name ?? clientNames.get(d.client_id) ?? null,
      responsible_id: d.responsible_id, responsible_name: d.responsible_name ?? null,
      link: null, description: `${d.area} · ${d.status}`, href: "/demandas",
    })
  }

  for (const p of productions) {
    if (!p.post_date || productionIdsInQueue.has(p.id)) continue
    const date = dayToIso(p.post_date)
    if (!inRange(date)) continue
    items.push({
      id: `producao-${p.id}`, source: "producao",
      title: p.title || `${p.type} · ${p.client_name ?? ""}`.trim(),
      type: "publicacao",
      status: p.status === "Publicado" ? "concluido" : p.status === "Aprovado" ? "agendado" : "pendente",
      date, all_day: true,
      client_id: p.client_id, client_name: p.client_name ?? clientNames.get(p.client_id) ?? null,
      responsible_id: p.responsible_id ?? null, responsible_name: p.responsible_name ?? null,
      link: null, description: `${p.type} · ${p.status}`, href: "/producao",
    })
  }

  for (const pay of payments) {
    if (!pay.due_date) continue
    const date = dayToIso(pay.due_date)
    if (!inRange(date)) continue
    items.push({
      id: `cobranca-${pay.id}`, source: "cobranca",
      title: `Cobrança · ${pay.client_name ?? (pay.client_id ? clientNames.get(pay.client_id) : "") ?? ""}`.trim(),
      type: "pagamento", status: pay.is_paid ? "concluido" : "pendente",
      date, all_day: true,
      client_id: pay.client_id, client_name: pay.client_name ?? (pay.client_id ? clientNames.get(pay.client_id) ?? null : null),
      responsible_id: null, responsible_name: null,
      link: null,
      description: `R$ ${Number(pay.amount).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}${pay.is_paid ? " · pago" : ""}`,
      href: "/cobrancas",
    })
  }

  items.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())
  return items
}

export async function saveCalendarEvent(input: CalendarEventInput): Promise<{ ok: boolean; error?: string }> {
  const supabase = await createClient()
  const payload = {
    title: input.title,
    description: input.description ?? null,
    type: input.type,
    status: input.status,
    starts_at: input.starts_at,
    all_day: input.all_day,
    client_id: input.client_id || null,
    responsible_id: input.responsible_id || null,
    link: input.link ?? null,
    updated_at: new Date().toISOString(),
  }
  const { error } = input.id
    ? await supabase.from("calendar_events").update(payload).eq("id", input.id)
    : await supabase.from("calendar_events").insert(payload)
  return error ? { ok: false, error: error.message } : { ok: true }
}

export async function moveCalendarEvent(id: string, startsAt: string): Promise<{ ok: boolean; error?: string }> {
  const supabase = await createClient()
  const { error } = await supabase.from("calendar_events")
    .update({ starts_at: startsAt, updated_at: new Date().toISOString() }).eq("id", id)
  return error ? { ok: false, error: error.message } : { ok: true }
}

export async function deleteCalendarEvent(id: string): Promise<{ ok: boolean; error?: string }> {
  const supabase = await createClient()
  const { error } = await supabase.from("calendar_events").delete().eq("id", id)
  return error ? { ok: false, error: error.message } : { ok: true }
}
