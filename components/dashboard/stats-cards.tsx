import { getDashboardStats } from '@/lib/data/dashboard'
import { SectionTitle, SummaryStrip } from '@/components/shared/screen-kit'

export async function StatsCards() {
  const stats = await getDashboardStats()

  return (
    <section className="space-y-2">
      <SectionTitle>Agência</SectionTitle>
      <SummaryStrip
        columns={4}
        items={[
          { label: 'Clientes ativos', value: stats.activeClients },
          { label: 'Demandas em aberto', value: stats.pendingDemands },
          { label: 'Demandas atrasadas', value: stats.lateDemands, tone: stats.lateDemands > 0 ? 'danger' : 'neutral' },
          { label: 'Alertas pendentes', value: stats.unreadAlerts, tone: stats.unreadAlerts > 0 ? 'warning' : 'neutral' },
        ]}
      />
    </section>
  )
}
