// Catálogo único de métricas além das básicas (gasto, impressões, cliques).
// Alimenta a aba Tráfego (colunas escolhíveis) e o relatório (seção "Outros eventos").
//
// Duas origens:
//  - actions: eventos que o Meta devolve em raw.actions. A Meta repete o mesmo evento com nomes
//    diferentes: vale o primeiro apelido que existir, para não contar em dobro.
//  - column: colunas próprias da tabela ads_insights_daily (vídeo, cliques de saída), preenchidas pelo n8n.

export type MetricGroup = 'conversao' | 'engajamento' | 'video'

export interface MetricDef {
  key: string
  label: string
  group: MetricGroup
  aliases?: string[]
  column?: string
}

export const METRICS: MetricDef[] = [
  // Conversões
  { key: 'leads', label: 'Leads', group: 'conversao', aliases: ['lead', 'onsite_conversion.lead_grouped', 'offsite_conversion.fb_pixel_lead'] },
  { key: 'messages', label: 'Conversas iniciadas', group: 'conversao', aliases: ['onsite_conversion.messaging_conversation_started_7d'] },
  { key: 'purchases', label: 'Compras', group: 'conversao', aliases: ['omni_purchase', 'purchase', 'offsite_conversion.fb_pixel_purchase'] },
  { key: 'add_to_cart', label: 'Adições ao carrinho', group: 'conversao', aliases: ['omni_add_to_cart', 'add_to_cart', 'offsite_conversion.fb_pixel_add_to_cart'] },
  { key: 'checkout', label: 'Início de checkout', group: 'conversao', aliases: ['omni_initiated_checkout', 'initiate_checkout', 'offsite_conversion.fb_pixel_initiate_checkout'] },
  { key: 'page_views', label: 'Visualizações da página', group: 'conversao', aliases: ['omni_landing_page_view', 'landing_page_view'] },
  // Engajamento
  { key: 'post_engagement', label: 'Engajamento com a publicação', group: 'engajamento', aliases: ['post_engagement'] },
  { key: 'reactions', label: 'Reações', group: 'engajamento', aliases: ['post_reaction'] },
  { key: 'comments', label: 'Comentários', group: 'engajamento', aliases: ['comment'] },
  { key: 'shares', label: 'Compartilhamentos', group: 'engajamento', aliases: ['post'] },
  { key: 'saves', label: 'Salvamentos', group: 'engajamento', aliases: ['onsite_conversion.post_save'] },
  { key: 'outbound_clicks', label: 'Cliques de saída', group: 'engajamento', column: 'outbound_clicks' },
  // Vídeo
  { key: 'video_views', label: 'Visualizações de vídeo (3s)', group: 'video', aliases: ['video_view'] },
  { key: 'thruplays', label: 'ThruPlay (15s ou completo)', group: 'video', column: 'thruplays' },
  { key: 'video_p25', label: 'Vídeo assistido 25%', group: 'video', column: 'video_p25' },
  { key: 'video_p50', label: 'Vídeo assistido 50%', group: 'video', column: 'video_p50' },
  { key: 'video_p75', label: 'Vídeo assistido 75%', group: 'video', column: 'video_p75' },
  { key: 'video_p100', label: 'Vídeo assistido 100%', group: 'video', column: 'video_p100' },
]

export const GROUP_LABEL: Record<MetricGroup, string> = {
  conversao: 'Conversões',
  engajamento: 'Engajamento',
  video: 'Vídeo',
}

// Valores de uma linha da tabela (um anúncio num dia) para cada métrica do catálogo
export function eventsOfRow(row: any): Record<string, number> {
  const out: Record<string, number> = {}
  const actions: any[] = (row.raw && row.raw.actions) || []
  for (const m of METRICS) {
    if (m.column) {
      const v = Number(row[m.column])
      if (v > 0) out[m.key] = v
    } else if (m.aliases) {
      const found = m.aliases.map((a) => actions.find((x) => x.action_type === a)).find(Boolean)
      const v = found ? Number(found.value) : 0
      if (v > 0) out[m.key] = v
    }
  }
  return out
}

export function addEvents(into: Record<string, number>, row: any) {
  const e = eventsOfRow(row)
  for (const k of Object.keys(e)) into[k] = (into[k] || 0) + e[k]
}
