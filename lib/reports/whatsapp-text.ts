import { metricsFor } from '@/components/reports/report-view'
import { buildGroups } from '@/lib/reports/visibility'
import { glossaryFor } from '@/lib/reports/glossary'
import type { ReportSnapshot } from '@/lib/data/client-reports'

// Monta o texto do relatório para colar no WhatsApp (negrito com *, itálico com _).
// `hidden` são as chaves que ficam de fora (mesmo formato de snapshot.hidden).

export interface WhatsAppTextOptions {
  hidden: Set<string>
  explain: boolean   // explicação de cada dado
  compare: boolean   // variação contra o período anterior
  link?: string      // link do relatório completo (omitido se vazio)
}

const brl = (v: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v || 0)
const num = (v: number) => new Intl.NumberFormat('pt-BR').format(Math.round(v || 0))
const short = (v: string) => v.split('-').reverse().slice(0, 2).join('/')

function delta(current: number, previous: number): string {
  if (!previous || previous <= 0) return current > 0 ? 'novo' : ''
  const change = ((current - previous) / previous) * 100
  if (Math.abs(change) < 0.5) return 'igual'
  return `${change > 0 ? '▲' : '▼'} ${Math.abs(change).toFixed(1).replace('.', ',')}%`
}

export function buildWhatsAppText(s: ReportSnapshot, o: WhatsAppTextOptions): string {
  const { main, extra } = metricsFor(s)
  const metric = new Map([...main, ...extra].map((m) => [`m:${m.key}`, m]))
  const event = new Map((s.events || []).map((e) => [`e:${e.key}`, e]))
  const cur = s.total.current
  const prev = s.total.previous

  const days = Math.round((Date.parse(s.period.end) - Date.parse(s.period.start)) / 86400000) + 1
  const lines: string[] = [
    `📊 *Relatório ${days === 7 ? 'semanal' : 'de tráfego pago'} · ${s.client_name}*`,
    `📅 ${short(s.period.start)} a ${short(s.period.end)}` +
      (o.compare ? ` (comparado com ${short(s.previous_period.start)} a ${short(s.previous_period.end)})` : ''),
  ]

  const note = (key: string) => {
    if (!o.explain) return null
    const g = glossaryFor(key, s.result_label)
    return g ? `   _${g.help}_` : null
  }

  for (const group of buildGroups(s)) {
    const block: string[] = []
    for (const item of group.items) {
      if (o.hidden.has(item.key)) continue
      const g = glossaryFor(item.key, s.result_label)
      const name = g?.name || item.label
      let line: string | null = null

      const m = metric.get(item.key)
      const e = event.get(item.key)
      if (m) {
        const d = o.compare ? delta(cur[m.key], prev[m.key]) : ''
        line = `• *${name}:* ${m.format(cur[m.key])}${d ? ` (${d})` : ''}`
      } else if (e) {
        const d = o.compare ? delta(e.current, e.previous) : ''
        const cost = e.cost != null ? ` · ${brl(e.cost)} cada` : ''
        line = `• *${name}:* ${num(e.current)}${d ? ` (${d})` : ''}${cost}`
      } else if (item.key === 's:instagram') {
        for (const a of s.instagram || []) {
          const diff = a.previous == null ? null : a.followers - a.previous
          const change = diff == null ? '' : ` (${diff > 0 ? '+' : ''}${num(diff)})`
          block.push(`• *@${a.username}:* ${num(a.followers)} seguidores${o.compare ? change : ''}`)
        }
        const n = note(item.key)
        if (n && (s.instagram || []).length) block.push(n)
        continue
      }
      if (!line) continue // seção sem texto (ex.: separado por plataforma)
      block.push(line)
      const n = note(item.key)
      if (n) block.push(n)
    }
    if (block.length) lines.push('', `*${group.title}*`, ...block)
  }

  if (o.link) lines.push('', `🔗 Relatório completo com todos os detalhes:`, o.link)
  return lines.join('\n')
}
