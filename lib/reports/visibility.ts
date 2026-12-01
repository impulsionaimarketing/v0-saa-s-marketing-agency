import { metricsFor } from '@/components/reports/report-view'
import { GROUP_LABEL, type MetricGroup } from '@/lib/ads/events'
import type { ReportSnapshot } from '@/lib/data/client-reports'

// Lista de tudo que pode aparecer num relatório, agrupado, com a chave usada em snapshot.hidden:
//   m:<métrica>  resumo e detalhes · e:<evento>  conversões, engajamento, vídeo · s:<seção>  Instagram, plataformas
// Usado no painel de cada relatório e na janela de envio da aba Relatórios.

export type VisItem = { key: string; label: string }
export type VisGroup = { title: string; items: VisItem[] }

export function buildGroups(s: ReportSnapshot): VisGroup[] {
  const { main, extra } = metricsFor(s)
  const groups: VisGroup[] = [
    { title: 'Resumo do período', items: main.map((m) => ({ key: `m:${m.key}`, label: m.label })) },
    { title: 'Detalhes', items: extra.map((m) => ({ key: `m:${m.key}`, label: m.label })) },
  ]

  const byGroup = new Map<string, VisItem[]>()
  for (const e of s.events || []) {
    const title = GROUP_LABEL[e.group as MetricGroup] || 'Outros eventos'
    if (!byGroup.has(title)) byGroup.set(title, [])
    byGroup.get(title)!.push({ key: `e:${e.key}`, label: e.label })
  }
  for (const [title, items] of byGroup) groups.push({ title, items })

  const sections: VisItem[] = []
  if ((s.instagram || []).length) sections.push({ key: 's:instagram', label: 'Seguidores do Instagram' })
  if (s.platforms.length > 1) sections.push({ key: 's:platforms', label: 'Separado por plataforma (Meta / Google)' })
  if (sections.length) groups.push({ title: 'Seções', items: sections })
  return groups
}

// Junta os grupos de vários relatórios (cada cliente tem métricas diferentes), sem repetir itens
export function mergeGroups(snapshots: ReportSnapshot[]): VisGroup[] {
  const out = new Map<string, Map<string, VisItem>>()
  for (const s of snapshots) {
    for (const g of buildGroups(s)) {
      if (!out.has(g.title)) out.set(g.title, new Map())
      for (const i of g.items) if (!out.get(g.title)!.has(i.key)) out.get(g.title)!.set(i.key, i)
    }
  }
  return Array.from(out, ([title, items]) => ({ title, items: Array.from(items.values()) }))
}
