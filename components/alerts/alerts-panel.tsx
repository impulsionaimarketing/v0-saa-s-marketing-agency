'use client'

import { useState, useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { FilterPill, PillRow, StatusTag, SummaryStrip } from '@/components/shared/screen-kit'
import { toast } from 'sonner'
import { 
  AlertCircle, 
  CreditCard, 
  Ban, 
  TrendingDown, 
  FileX, 
  CheckCircle,
  Loader2
} from 'lucide-react'
import { getAlerts, resolveAlert, type Alert } from '@/lib/data/alerts'
import { cn } from '@/lib/utils'

const alertIcons = {
  late_task: AlertCircle,
  no_balance: CreditCard,
  blocked_account: Ban,
  kpi_issue: TrendingDown,
  pending_report: FileX,
}

const alertTypeLabels = {
  late_task: 'Tarefa Atrasada',
  no_balance: 'Sem Saldo',
  blocked_account: 'Conta Bloqueada',
  kpi_issue: 'KPI Fora da Meta',
  pending_report: 'Relatório Pendente',
}

const severityTone = {
  high: 'danger',
  medium: 'warning',
  low: 'neutral',
} as const

const severityLabels = {
  high: 'Crítico',
  medium: 'Médio',
  low: 'Baixo',
}

export function AlertsPanel() {
  const [alerts, setAlerts] = useState<Alert[]>([])
  const [typeFilter, setTypeFilter] = useState<string>('all')
  const [severityFilter, setSeverityFilter] = useState<string>('all')
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    loadAlerts()
  }, [])

  // Carrega tudo de uma vez: assim os totais por gravidade não mudam ao filtrar
  async function loadAlerts() {
    try {
      setAlerts(await getAlerts({ is_resolved: false }))
    } catch (error) {
      console.error('[v0] Error loading alerts:', error)
      toast.error('Não consegui carregar os alertas.')
    } finally {
      setIsLoading(false)
    }
  }

  async function handleResolve(id: string) {
    try {
      await resolveAlert(id)
      setAlerts(prev => prev.filter(a => a.id !== id))
      toast.success('Alerta resolvido')
    } catch (error) {
      console.error('[v0] Error resolving alert:', error)
      toast.error('Não consegui resolver o alerta. Tente de novo.')
    }
  }

  const count = (severity: Alert['severity']) => alerts.filter(a => a.severity === severity).length
  const toggleSeverity = (severity: string) => setSeverityFilter((current) => (current === severity ? 'all' : severity))
  const shown = alerts.filter(
    (a) => (typeFilter === 'all' || a.type === typeFilter) && (severityFilter === 'all' || a.severity === severityFilter),
  )

  const formatDate = (dateString: string) => {
    const date = new Date(dateString)
    return date.toLocaleString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    })
  }

  if (isLoading) {
    return (
      <div className="flex justify-center py-12">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    )
  }

  return (
    <>
      <SummaryStrip
        columns={4}
        items={[
          { label: 'Total de alertas', value: alerts.length, active: severityFilter === 'all', onClick: () => setSeverityFilter('all') },
          { label: 'Críticos', value: count('high'), tone: count('high') ? 'danger' : 'neutral', active: severityFilter === 'high', onClick: () => toggleSeverity('high') },
          { label: 'Médios', value: count('medium'), tone: count('medium') ? 'warning' : 'neutral', active: severityFilter === 'medium', onClick: () => toggleSeverity('medium') },
          { label: 'Baixos', value: count('low'), active: severityFilter === 'low', onClick: () => toggleSeverity('low') },
        ]}
      />

      <PillRow>
        <FilterPill
          label="Tipo de alerta"
          value={typeFilter}
          onChange={setTypeFilter}
          options={[
            { value: 'all', label: 'Todos os tipos' },
            ...Object.entries(alertTypeLabels).map(([value, label]) => ({ value, label })),
          ]}
        />
        <FilterPill
          label="Gravidade"
          value={severityFilter}
          onChange={setSeverityFilter}
          options={[
            { value: 'all', label: 'Todas as gravidades' },
            ...Object.entries(severityLabels).map(([value, label]) => ({ value, label })),
          ]}
        />
      </PillRow>

      {shown.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-12 text-center">
          <CheckCircle className="mb-3 h-10 w-10 text-success" />
          <p className="text-lg font-medium">Tudo em ordem!</p>
          <p className="text-muted-foreground">Não há alertas para os filtros selecionados</p>
        </div>
      ) : (
        <ul className="divide-y divide-border">
          {shown.map((alert) => {
            const Icon = alertIcons[alert.type] || AlertCircle
            return (
              <li key={alert.id} className="flex items-start gap-3 py-3">
                <span
                  className={cn(
                    'mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl',
                    alert.severity === 'high' ? 'bg-destructive/10 text-destructive' :
                    alert.severity === 'medium' ? 'bg-warning/15 text-warning' : 'bg-secondary text-muted-foreground',
                  )}
                >
                  <Icon className="h-5 w-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold leading-snug">{alert.title}</p>
                  {alert.description && <p className="mt-0.5 text-sm text-muted-foreground">{alert.description}</p>}
                  <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                    <StatusTag tone={severityTone[alert.severity]}>{severityLabels[alert.severity]}</StatusTag>
                    <span>{alertTypeLabels[alert.type]}</span>
                    {alert.client_name && <span>{alert.client_name}</span>}
                    <span>{formatDate(alert.created_at)}</span>
                  </div>
                </div>
                <Button variant="outline" className="shrink-0 px-3" onClick={() => handleResolve(alert.id)}>
                  Resolver
                </Button>
              </li>
            )
          })}
        </ul>
      )}
    </>
  )
}
