"use server"

import { createClient } from "@/lib/supabase/server"

// Envia os relatórios escolhidos para o grupo de WhatsApp de cada cliente.
// Quem manda a mensagem é o n8n (fluxo "Relatórios - enviar no WhatsApp"), que guarda a chave da Evolution.
// Só marca como "enviado" o que o n8n confirmou.

const DEFAULT_URL = "https://n8n.impulsionaimarketing.com.br/webhook/relatorios/enviar"
const fmtBR = (v: string) => v.split("-").reverse().slice(0, 2).join("/")

export interface SendResult {
  report_id: string
  client_name: string
  ok: boolean
  error?: string
}

export async function sendReportsToWhatsApp(
  reportIds: string[],
  template: string,
  hidden?: string[],
): Promise<SendResult[]> {
  if (!Array.isArray(reportIds) || reportIds.length === 0) throw new Error("Escolha ao menos um relatório.")
  if (reportIds.length > 30) throw new Error("Envie no máximo 30 por vez.")
  if (!template.includes("{link}")) throw new Error("A mensagem precisa ter {link}, senão o cliente não recebe o relatório.")

  const secret = process.env.REPORTS_CRON_SECRET
  if (!secret) throw new Error("REPORTS_CRON_SECRET não está configurado no servidor.")

  const supabase = await createClient()
  const { data, error } = await supabase
    .from("client_reports")
    .select("id, status, token, period_start, period_end, snapshot, clients:client_id (name, whatsapp_group_id)")
    .in("id", reportIds)
  if (error) throw new Error("Erro ao ler os relatórios: " + error.message)

  // Métricas que o usuário desmarcou na janela de envio (vale para todos os relatórios desta remessa)
  const clean = hidden
    ? Array.from(new Set(hidden.filter((k) => /^[a-z]:[A-Za-z0-9_.@-]{1,60}$/.test(k)))).slice(0, 120)
    : null

  const origin = process.env.NEXT_PUBLIC_SITE_URL || "https://dashboard.impulsionaimarketing.com.br"
  const results = new Map<string, SendResult>()
  const items: { report_id: string; group_id: string; text: string }[] = []

  for (const r of (data || []) as any[]) {
    const name = r.clients?.name || r.snapshot?.client_name || "Cliente"
    if (r.status !== "rascunho") {
      results.set(r.id, { report_id: r.id, client_name: name, ok: false, error: "já foi enviado" })
      continue
    }
    const group = r.clients?.whatsapp_group_id
    if (!group) {
      results.set(r.id, { report_id: r.id, client_name: name, ok: false, error: "cliente sem grupo de WhatsApp cadastrado" })
      continue
    }
    const text = template
      .replaceAll("{cliente}", name)
      .replaceAll("{periodo}", `${fmtBR(r.period_start)} a ${fmtBR(r.period_end)}`)
      .replaceAll("{link}", `${origin}/relatorio/${r.token}`)
    items.push({ report_id: r.id, group_id: group, text })
    if (clean) {
      await supabase
        .from("client_reports")
        .update({ snapshot: { ...r.snapshot, hidden: clean } })
        .eq("id", r.id)
        .eq("status", "rascunho")
    }
  }

  if (items.length) {
    let answered: { report_id: string; ok: boolean; error?: string }[] = []
    try {
      const res = await fetch(process.env.REPORTS_SEND_WEBHOOK_URL || DEFAULT_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-cron-secret": secret },
        body: JSON.stringify({ items }),
        signal: AbortSignal.timeout(120000),
      })
      if (!res.ok) throw new Error(`o n8n respondeu ${res.status}`)
      const body = await res.json()
      answered = Array.isArray(body?.results) ? body.results : []
    } catch (e) {
      const why = e instanceof Error ? e.message : String(e)
      for (const it of items) {
        const r = (data as any[]).find((x) => x.id === it.report_id)
        results.set(it.report_id, {
          report_id: it.report_id,
          client_name: r?.clients?.name || "Cliente",
          ok: false,
          error: `não consegui falar com o n8n (${why}). Confira se o fluxo está ativo.`,
        })
      }
    }

    const okIds: string[] = []
    for (const it of items) {
      if (results.has(it.report_id)) continue
      const a = answered.find((x) => x.report_id === it.report_id)
      const r = (data as any[]).find((x) => x.id === it.report_id)
      const name = r?.clients?.name || "Cliente"
      if (a?.ok) {
        okIds.push(it.report_id)
        results.set(it.report_id, { report_id: it.report_id, client_name: name, ok: true })
      } else {
        results.set(it.report_id, {
          report_id: it.report_id,
          client_name: name,
          ok: false,
          error: a?.error || "o n8n não confirmou o envio",
        })
      }
    }
    if (okIds.length) {
      await supabase
        .from("client_reports")
        .update({ status: "enviado", sent_at: new Date().toISOString() })
        .in("id", okIds)
        .eq("status", "rascunho")
    }
  }

  return reportIds.map((id) => results.get(id) || { report_id: id, client_name: "Cliente", ok: false, error: "relatório não encontrado" })
}
