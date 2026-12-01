'use client'

import React, { useState, useEffect, useMemo, useTransition, useRef } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Play, Plus, Search, Calendar, User, GripVertical, Loader2, Pencil, Trash2, ChevronDown, Check, AlertTriangle, Film, Palette, ExternalLink, Clock, ArrowUpDown, SlidersHorizontal } from 'lucide-react'
import { getDemands, updateDemandStatus, deleteDemand, type Demand } from '@/lib/data/demands'
import { getClients } from '@/lib/data/clients'
import { getUsers } from '@/lib/data/users'
import { getVideoScriptByDemandId, type VideoScript } from '@/lib/data/video-scripts'
import { getArteBriefByDemandId, type ArteBrief } from '@/lib/data/arte-briefs'
import { DemandFormDialog } from './demand-form-dialog'
import { DeleteDialog } from '@/components/shared/delete-dialog'
import { cn } from '@/lib/utils'
import { useAuth } from '@/lib/hooks/use-auth'
import { usePersistedFilters } from '@/lib/hooks/use-persisted-filters'
import { useDragScroll } from '@/lib/hooks/use-drag-scroll'

type DemandStatus = Demand['status']

const columns: { id: DemandStatus; title: string; color: string }[] = [
  { id: 'A Fazer', title: 'A Fazer', color: 'bg-muted' },
  { id: 'Em Produção', title: 'Fazendo', color: 'bg-warning' },
  { id: 'Publicado', title: 'Feito', color: 'bg-success' },
]

const areaColors: Record<string, string> = {
  'Arte': 'bg-chart-3/10 text-chart-3 border-chart-3/20',
  'Vídeo': 'bg-chart-2/10 text-chart-2 border-chart-2/20',
  'Tráfego': 'bg-primary/10 text-primary border-primary/20',
  'Comunicação': 'bg-chart-4/10 text-chart-4 border-chart-4/20',
}

function isOverdue(deadline: string | null, status: DemandStatus): boolean {
  if (!deadline || status === 'Publicado') return false
  const now = new Date()
  now.setHours(0, 0, 0, 0)
  const d = new Date(deadline.includes('T') ? deadline : deadline + 'T00:00:00')
  return d < now
}

function formatDeadline(deadline: string | null): string {
  if (!deadline) return ''
  const d = new Date(deadline.includes('T') ? deadline : deadline + 'T00:00:00')
  if (isNaN(d.getTime())) return '—'
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })
}

// Retorna a data de calendário local (YYYY-MM-DD) do prazo, coerente com o que
// é exibido ao usuário. Usado para comparar no filtro de datas sem sofrer com
// deslocamentos de hora/fuso horário.
function toLocalDateKey(deadline: string): string {
  const d = new Date(deadline.includes('T') ? deadline : deadline + 'T00:00:00')
  if (isNaN(d.getTime())) return ''
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

// ─── Detail Modal ────────────────────────────────────────────────────────────
function DemandDetailModal({
  demand,
  open,
  onClose,
}: {
  demand: Demand | null
  open: boolean
  onClose: () => void
}) {
  const [videoScript, setVideoScript] = useState<VideoScript | null>(null)
  const [arteBrief, setArteBrief] = useState<ArteBrief | null>(null)
  const [loadingDetail, setLoadingDetail] = useState(false)

  useEffect(() => {
    if (!demand || !open) return
    setVideoScript(null)
    setArteBrief(null)

    if (demand.area === 'Vídeo') {
      setLoadingDetail(true)
      getVideoScriptByDemandId(demand.id)
        .then(setVideoScript)
        .finally(() => setLoadingDetail(false))
    } else if (demand.area === 'Arte') {
      setLoadingDetail(true)
      getArteBriefByDemandId(demand.id)
        .then(setArteBrief)
        .finally(() => setLoadingDetail(false))
    }
  }, [demand, open])

  if (!demand) return null

  const overdue = isOverdue(demand.deadline, demand.status)

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <div className="flex items-start gap-3">
            {demand.area === 'Vídeo' ? (
              <Film className="h-5 w-5 text-chart-2 mt-0.5 shrink-0" />
            ) : demand.area === 'Arte' ? (
              <Palette className="h-5 w-5 text-chart-3 mt-0.5 shrink-0" />
            ) : null}
            <div className="flex-1 min-w-0">
              <DialogTitle className="text-left leading-tight">{demand.name}</DialogTitle>
              <div className="flex flex-wrap items-center gap-2 mt-2">
                <Badge variant="outline" className={cn('text-xs', areaColors[demand.area])}>
                  {demand.area}
                </Badge>
                <Badge variant="secondary" className="text-xs">{demand.status === 'Em Produção' ? 'Fazendo' : demand.status}</Badge>
                {overdue && (
                  <Badge variant="destructive" className="text-xs flex items-center gap-1">
                    <AlertTriangle className="h-3 w-3" />
                    Atrasado
                  </Badge>
                )}
              </div>
            </div>
          </div>
        </DialogHeader>

        <div className="space-y-4 mt-2">
          <div className="grid grid-cols-2 gap-3 text-sm">
            <div>
              <p className="text-xs text-muted-foreground mb-1">Cliente</p>
              <p className="font-medium">{demand.client_name || '—'}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground mb-1">Responsável</p>
              <p className="font-medium">{demand.responsible_name || 'Não atribuído'}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground mb-1">Prazo</p>
              <p className={cn('font-medium', overdue && 'text-destructive')}>
                {demand.deadline
                  ? (() => {
                      const raw = demand.deadline
                      const d = new Date(raw.includes('T') ? raw : raw + 'T00:00:00')
                      if (isNaN(d.getTime())) return '—'
                      return d.toLocaleString('pt-BR', {
                        year: 'numeric',
                        month: '2-digit',
                        day: '2-digit',
                        hour12: false,
                        hour: '2-digit',
                        minute: '2-digit'
                      })
                    })()
                  : '—'}
              </p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground mb-1">Prioridade</p>
              <p className="font-medium capitalize">{demand.priority}</p>
            </div>
          </div>

          {demand.description && (
            <div>
              <p className="text-xs text-muted-foreground mb-1">Descrição</p>
              <p className="text-sm whitespace-pre-wrap bg-secondary/40 rounded-md p-3">
                {demand.description}
              </p>
            </div>
          )}

          {demand.area === 'Vídeo' && (
            <div className="border border-border rounded-lg overflow-hidden">
              <div className="flex items-center gap-2 px-4 py-2 bg-chart-2/10 border-b border-border">
                <Film className="h-4 w-4 text-chart-2" />
                <span className="font-semibold text-sm text-chart-2">Roteiro</span>
              </div>
              {loadingDetail ? (
                <div className="flex items-center justify-center py-8">
                  <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
                </div>
              ) : videoScript ? (
                <div className="p-4 space-y-3 text-sm">
                  {videoScript.format && (
                    <div>
                      <p className="text-xs text-muted-foreground mb-1">Formato</p>
                      <p>{videoScript.format}</p>
                    </div>
                  )}
                  {videoScript.script_text && (
                    <div>
                      <p className="text-xs text-muted-foreground mb-1">Roteiro</p>
                      <p className="whitespace-pre-wrap bg-secondary/40 rounded-md p-3 text-sm leading-relaxed">
                        {videoScript.script_text}
                      </p>
                    </div>
                  )}
                  {videoScript.reference_links && (
                    <div>
                      <p className="text-xs text-muted-foreground mb-1">Referências</p>
                      <a
                        href={videoScript.reference_links}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-1 text-primary hover:underline text-xs"
                      >
                        <ExternalLink className="h-3 w-3" />
                        {videoScript.reference_links}
                      </a>
                    </div>
                  )}
                  <div className="flex items-center gap-2 text-xs text-muted-foreground pt-2 border-t border-border">
                    <Clock className="h-3 w-3" />
                    <span>Status do roteiro: {videoScript.status}</span>
                  </div>
                </div>
              ) : (
                <p className="text-sm text-muted-foreground p-4">
                  Nenhum roteiro vinculado a esta demanda.
                </p>
              )}
            </div>
          )}

          {demand.area === 'Arte' && (
            <div className="border border-border rounded-lg overflow-hidden">
              <div className="flex items-center gap-2 px-4 py-2 bg-chart-3/10 border-b border-border">
                <Palette className="h-4 w-4 text-chart-3" />
                <span className="font-semibold text-sm text-chart-3">Briefing de Arte</span>
              </div>
              {loadingDetail ? (
                <div className="flex items-center justify-center py-8">
                  <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
                </div>
              ) : arteBrief ? (
                <div className="p-4 space-y-3 text-sm">
                  {arteBrief.format && (
                    <div>
                      <p className="text-xs text-muted-foreground mb-1">Formato</p>
                      <p>{arteBrief.format}</p>
                    </div>
                  )}
                  {arteBrief.description && (
                    <div>
                      <p className="text-xs text-muted-foreground mb-1">Descrição</p>
                      <p className="whitespace-pre-wrap bg-secondary/40 rounded-md p-3 text-sm leading-relaxed">
                        {arteBrief.description}
                      </p>
                    </div>
                  )}
                  {arteBrief.colors && (
                    <div>
                      <p className="text-xs text-muted-foreground mb-1">Cores</p>
                      <p>{arteBrief.colors}</p>
                    </div>
                  )}
                  {arteBrief.elements && (
                    <div>
                      <p className="text-xs text-muted-foreground mb-1">Elementos</p>
                      <p>{arteBrief.elements}</p>
                    </div>
                  )}
                  {arteBrief.reference_links && (
                    <div>
                      <p className="text-xs text-muted-foreground mb-1">Referências</p>
                      <a
                        href={arteBrief.reference_links}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-1 text-primary hover:underline text-xs"
                      >
                        <ExternalLink className="h-3 w-3" />
                        {arteBrief.reference_links}
                      </a>
                    </div>
                  )}
                  <div className="flex items-center gap-2 text-xs text-muted-foreground pt-2 border-t border-border">
                    <Clock className="h-3 w-3" />
                    <span>Status do briefing: {arteBrief.status}</span>
                  </div>
                </div>
              ) : (
                <p className="text-sm text-muted-foreground p-4">
                  Nenhum briefing vinculado a esta demanda.
                </p>
              )}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}

// ─── Main Kanban ─────────────────────────────────────────────────────────────
export function DemandsKanban() {
  const { user } = useAuth()
  const [demandItems, setDemandItems] = useState<Demand[]>([])
  const [clients, setClients] = useState<{ id: string; name: string; active: boolean }[]>([])
  const [users, setUsers] = useState<{ id: string; name: string }[]>([])
  const [draggedItem, setDraggedItem] = useState<Demand | null>(null)
  const [dragOverId, setDragOverId] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()
  const [isLoading, setIsLoading] = useState(true)
  const [selectedDemand, setSelectedDemand] = useState<Demand | null>(null)
  const [detailOpen, setDetailOpen] = useState(false)

  const [filters, setFilter, resetFilters] = usePersistedFilters('demands-filters', {
    searchQuery: '',
    clientFilter: 'all',
    areaFilter: [] as string[],
    responsibleFilter: 'all',
    dateFrom: '',
    dateTo: '',
    statusFilter: 'all' as 'all' | 'a-fazer' | 'fazendo' | 'feito' | 'atrasado',
    sortOption: 'none' as 'none' | 'deadline-asc' | 'deadline-desc',
    groupBy: 'status' as 'status' | 'cliente',
  })

  const [areaDropdownOpen, setAreaDropdownOpen] = useState(false)
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [mobileColumn, setMobileColumn] = useState<string | null>(null)
  const [reorganizeModes, setReorganizeModes] = useState<Record<string, boolean>>({})
  const [reorderDraggedId, setReorderDraggedId] = useState<string | null>(null)
  const [reorderDragOverId, setReorderDragOverId] = useState<string | null>(null)
  const AREAS = ['Arte', 'Vídeo', 'Tráfego', 'Comunicação']
  const { onDragStart: dragScrollStart, onDragEnd: dragScrollEnd } = useDragScroll()

  const toggleArea = (area: string) => {
    const current = filters.areaFilter as string[]
    const updated = current.includes(area)
      ? current.filter((a) => a !== area)
      : [...current, area]
    setFilter('areaFilter', updated)
  }

  useEffect(() => {
    loadData()
  }, [user])

  async function loadData() {
    try {
      const [demandsData, clientsData, usersData] = await Promise.all([
        getDemands({ current_user_id: user?.id, current_user_role: user?.role }),
        getClients(),
        getUsers(),
      ])
      setDemandItems(demandsData)
      setClients(clientsData.map(c => ({ id: c.id, name: c.name, active: c.contract_status === 'Ativo' })))
      setUsers(usersData.map(u => ({ id: u.id, name: u.name })))
    } catch (error) {
      console.error('[v0] Error loading data:', error)
    } finally {
      setIsLoading(false)
    }
  }

  const handleStart = (e: React.MouseEvent, demand: Demand) => {
    e.stopPropagation()
    if (demand.status !== 'A Fazer') return
    setDemandItems((prev) =>
      prev.map((d) => d.id === demand.id ? { ...d, status: 'Em Produção' } : d)
    )
    startTransition(async () => {
      try {
        await updateDemandStatus(demand.id, 'Em Produção')
      } catch {
        loadData()
      }
    })
  }

  const handlePublish = (e: React.MouseEvent, demand: Demand) => {
    e.stopPropagation()
    if (demand.status === 'Publicado') return
    setDemandItems((prev) =>
      prev.map((d) => d.id === demand.id ? { ...d, status: 'Publicado' } : d)
    )
    startTransition(async () => {
      try {
        await updateDemandStatus(demand.id, 'Publicado')
      } catch {
        loadData()
      }
    })
  }

  const filteredDemands = useMemo(() => {
    const { searchQuery, clientFilter, areaFilter, responsibleFilter, dateFrom, dateTo, statusFilter } = filters
    return demandItems.filter((demand) => {
      if (demand.status === 'Atrasado') return false
      const overdue = isOverdue(demand.deadline, demand.status)
      const isFeito = demand.status === 'Publicado'

      if (statusFilter === 'a-fazer' && (isFeito || demand.status === 'Em Produção')) return false
      if (statusFilter === 'fazendo' && demand.status !== 'Em Produção') return false
      if (statusFilter === 'feito' && !isFeito) return false
      if (statusFilter === 'atrasado' && (!overdue || isFeito)) return false

      const matchesSearch = demand.name.toLowerCase().includes(searchQuery.toLowerCase())
      const matchesClient = clientFilter === 'all' || demand.client_id === clientFilter
      const selectedAreas = areaFilter as string[]
      const matchesArea = selectedAreas.length === 0 || selectedAreas.includes(demand.area)
      const matchesResponsible = responsibleFilter === 'all' || demand.responsible_id === responsibleFilter

      let matchesDate = true
      if (demand.deadline) {
        const demandKey = toLocalDateKey(demand.deadline)
        if (dateFrom && demandKey < dateFrom) matchesDate = false
        if (dateTo && demandKey > dateTo) matchesDate = false
      } else if (dateFrom || dateTo) {
        matchesDate = false
      }

      return matchesSearch && matchesClient && matchesArea && matchesResponsible && matchesDate
    })
  }, [demandItems, filters])

  const sortedDemands = useMemo(() => {
    const { sortOption } = filters
    if (sortOption === 'none') return filteredDemands

    return [...filteredDemands].sort((a, b) => {
      const dateA = a.deadline ? new Date(a.deadline).getTime() : Infinity
      const dateB = b.deadline ? new Date(b.deadline).getTime() : Infinity

      if (sortOption === 'deadline-asc') {
        return dateA - dateB
      }
      return dateB - dateA
    })
  }, [filteredDemands, filters.sortOption])

  const boardColumns = useMemo(() => {
    if (filters.groupBy !== 'cliente') {
      return columns.map((column) => ({
        ...column,
        status: column.id as DemandStatus | undefined,
        demands: sortedDemands.filter((d) => d.status === column.id),
      }))
    }

    // Todos os clientes ativos ganham coluna, mesmo sem demandas
    const byClient = new Map<string, { title: string; demands: Demand[] }>()
    for (const client of clients) {
      if (!client.active) continue
      if (filters.clientFilter !== 'all' && client.id !== filters.clientFilter) continue
      byClient.set(client.id, { title: client.name, demands: [] })
    }
    for (const demand of sortedDemands) {
      const key = demand.client_id || 'sem-cliente'
      if (!byClient.has(key)) {
        byClient.set(key, { title: demand.client_name || 'Sem cliente', demands: [] })
      }
      byClient.get(key)!.demands.push(demand)
    }

    return [...byClient.entries()]
      .sort(([, a], [, b]) => a.title.localeCompare(b.title, 'pt-BR'))
      .map(([id, group]) => ({
        id,
        title: group.title,
        color: 'bg-primary',
        status: undefined as DemandStatus | undefined,
        // Pendentes primeiro, feitos no fim da coluna
        demands: [
          ...group.demands.filter((d) => d.status !== 'Publicado'),
          ...group.demands.filter((d) => d.status === 'Publicado'),
        ],
      }))
  }, [sortedDemands, clients, filters.groupBy, filters.clientFilter])

  const activeFilterCount =
    (filters.searchQuery ? 1 : 0) +
    (filters.clientFilter !== 'all' ? 1 : 0) +
    ((filters.areaFilter as string[]).length > 0 ? 1 : 0) +
    (filters.responsibleFilter !== 'all' ? 1 : 0) +
    (filters.statusFilter !== 'all' ? 1 : 0) +
    (filters.sortOption !== 'none' ? 1 : 0) +
    (filters.dateFrom ? 1 : 0) +
    (filters.dateTo ? 1 : 0)

  const handleDragStart = (e: React.DragEvent, demand: Demand) => {
    setDraggedItem(demand)
    e.dataTransfer.effectAllowed = 'move'
    dragScrollStart()
  }

  const handleDragEnd = () => {
    dragScrollEnd()
    setDraggedItem(null)
    setDragOverId(null)
  }

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault()
    e.dataTransfer.dropEffect = 'move'
  }

  const handleCardDragOver = (e: React.DragEvent, targetId: string) => {
    e.preventDefault()
    e.stopPropagation()
    if (draggedItem?.id !== targetId) setDragOverId(targetId)
  }

  const handleDrop = (e: React.DragEvent, newStatus: DemandStatus) => {
    e.preventDefault()
    if (!draggedItem) return

    setDemandItems((prev) => {
      const items = [...prev]
      const draggedIndex = items.findIndex((d) => d.id === draggedItem.id)
      if (draggedIndex === -1) return prev

      const [removed] = items.splice(draggedIndex, 1)
      removed.status = newStatus

      if (dragOverId) {
        const targetIndex = items.findIndex((d) => d.id === dragOverId)
        if (targetIndex !== -1) {
          items.splice(targetIndex, 0, removed)
        } else {
          items.push(removed)
        }
      } else {
        items.push(removed)
      }
      return items
    })

    if (draggedItem.status !== newStatus) {
      startTransition(async () => {
        try {
          await updateDemandStatus(draggedItem.id, newStatus)
        } catch {
          loadData()
        }
      })
    }

    setDraggedItem(null)
    setDragOverId(null)
  }

  const openDetail = (demand: Demand) => {
    setSelectedDemand(demand)
    setDetailOpen(true)
  }

  const toggleReorganize = (columnId: string) => {
    setReorganizeModes(prev => ({ ...prev, [columnId]: !prev[columnId] }))
  }

  const handleReorderDragStart = (e: React.DragEvent, demandId: string) => {
    setReorderDraggedId(demandId)
    e.dataTransfer.effectAllowed = 'move'
  }

  const handleReorderDragOver = (e: React.DragEvent, targetId: string) => {
    e.preventDefault()
    e.stopPropagation()
    if (targetId !== reorderDraggedId) setReorderDragOverId(targetId)
  }

  const handleReorderDrop = (e: React.DragEvent, targetId: string) => {
    e.preventDefault()
    e.stopPropagation()
    if (!reorderDraggedId || reorderDraggedId === targetId) return

    setDemandItems(prev => {
      const items = [...prev]
      const fromIdx = items.findIndex(d => d.id === reorderDraggedId)
      const toIdx = items.findIndex(d => d.id === targetId)
      if (fromIdx === -1 || toIdx === -1) return prev
      const [removed] = items.splice(fromIdx, 1)
      items.splice(toIdx, 0, removed)
      return items
    })

    setReorderDraggedId(null)
    setReorderDragOverId(null)
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    )
  }

  return (
    <>
      <DemandDetailModal
        demand={selectedDemand}
        open={detailOpen}
        onClose={() => setDetailOpen(false)}
      />

      {/* Toggle filtros + nova demanda */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => setFiltersOpen((v) => !v)}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-border bg-secondary px-2.5 sm:px-3 h-9 text-sm hover:bg-secondary/80 transition-colors"
          aria-label={filtersOpen ? 'Ocultar filtros' : 'Mostrar filtros'}
        >
          <SlidersHorizontal className="h-4 w-4" />
          <span className="hidden sm:inline">{filtersOpen ? 'Ocultar filtros' : 'Mostrar filtros'}</span>
          {activeFilterCount > 0 && (
            <Badge variant="secondary" className="text-xs px-1.5">
              {activeFilterCount}
            </Badge>
          )}
          <ChevronDown className={cn('hidden sm:block h-4 w-4 transition-transform', filtersOpen && 'rotate-180')} />
        </button>
        <div className="inline-flex items-center gap-1 rounded-md border border-border bg-secondary p-1 mr-auto min-w-0 flex-1 sm:flex-none">
          {([
            { value: 'status', label: 'Status', long: 'A Fazer / Feito' },
            { value: 'cliente', label: 'Cliente', long: 'Por cliente' },
          ] as const).map((option) => {
            const active = (filters.groupBy || 'status') === option.value
            return (
              <button
                key={option.value}
                type="button"
                onClick={() => setFilter('groupBy', option.value)}
                className={cn(
                  'flex-1 sm:flex-none px-3 h-7 text-xs sm:text-sm rounded transition-colors whitespace-nowrap',
                  active
                    ? 'bg-card text-foreground font-medium shadow-sm'
                    : 'text-muted-foreground hover:text-foreground'
                )}
              >
                <span className="sm:hidden">{option.label}</span>
                <span className="hidden sm:inline">{option.long}</span>
              </button>
            )
          })}
        </div>
        <DemandFormDialog
          onSuccess={loadData}
          trigger={
            <Button className="shrink-0 gap-2 px-3" aria-label="Nova demanda">
              <Plus className="h-4 w-4" />
              <span className="hidden sm:inline">Nova Demanda</span>
            </Button>
          }
        />
      </div>

      {/* Filters */}
      {filtersOpen && (
      <Card className="bg-card border-border">
        <CardContent className="p-4">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                type="search"
                placeholder="Buscar demanda..."
                value={filters.searchQuery}
                onChange={(e) => setFilter('searchQuery', e.target.value)}
                className="pl-9 bg-secondary border-border"
              />
            </div>
            <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-2">
              <Select value={filters.clientFilter} onValueChange={(v) => setFilter('clientFilter', v)}>
                <SelectTrigger className="w-full sm:w-36 bg-secondary border-border text-xs sm:text-sm">
                  <SelectValue placeholder="Cliente" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos</SelectItem>
                  {clients.map((c) => (
                    <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <div className="relative">
                <button
                  type="button"
                  onClick={() => setAreaDropdownOpen(!areaDropdownOpen)}
                  className="inline-flex items-center justify-between w-full sm:w-32 px-3 h-10 bg-secondary border border-border rounded-md text-xs sm:text-sm hover:bg-secondary/80 transition-colors"
                >
                  <span className="truncate">
                    {(filters.areaFilter as string[]).length === 0
                      ? 'Áreas'
                      : (filters.areaFilter as string[]).length === 1
                      ? (filters.areaFilter as string[])[0]
                      : `${(filters.areaFilter as string[]).length} áreas`}
                  </span>
                  <ChevronDown className="h-4 w-4 ml-2 shrink-0" />
                </button>
                {areaDropdownOpen && (
                  <>
                    <div className="fixed inset-0 z-10" onClick={() => setAreaDropdownOpen(false)} />
                    <div className="absolute left-0 top-full mt-1 w-48 bg-popover border border-border rounded-md shadow-lg z-20 p-1">
                      {AREAS.map((area) => (
                        <button
                          key={area}
                          type="button"
                          onClick={() => toggleArea(area)}
                          className="flex items-center gap-2 w-full px-3 py-2 text-sm hover:bg-accent rounded-sm transition-colors"
                        >
                          <div className={cn(
                            'h-4 w-4 border rounded flex items-center justify-center shrink-0',
                            (filters.areaFilter as string[]).includes(area)
                              ? 'bg-primary border-primary'
                              : 'border-input'
                          )}>
                            {(filters.areaFilter as string[]).includes(area) && (
                              <Check className="h-3 w-3 text-primary-foreground" />
                            )}
                          </div>
                          <span>{area}</span>
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </div>

              <Select value={filters.responsibleFilter} onValueChange={(v) => setFilter('responsibleFilter', v)}>
                <SelectTrigger className="w-full sm:w-36 bg-secondary border-border text-xs sm:text-sm">
                  <SelectValue placeholder="Responsável" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos</SelectItem>
                  {users.map((u) => (
                    <SelectItem key={u.id} value={u.id}>{u.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Select value={filters.statusFilter as string} onValueChange={(v) => setFilter('statusFilter', v)}>
                <SelectTrigger className="w-full sm:w-36 bg-secondary border-border text-xs sm:text-sm">
                  <SelectValue placeholder="Status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos status</SelectItem>
                  <SelectItem value="a-fazer">A Fazer</SelectItem>
                  <SelectItem value="fazendo">Fazendo</SelectItem>
                  <SelectItem value="feito">Feito</SelectItem>
                  <SelectItem value="atrasado">Atrasado</SelectItem>
                </SelectContent>
              </Select>

              <Select value={filters.sortOption} onValueChange={(v) => setFilter('sortOption', v)}>
                <SelectTrigger className="w-full sm:w-40 bg-secondary border-border text-xs sm:text-sm">
                  <SelectValue placeholder="Ordenar por" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Sem ordenação</SelectItem>
                  <SelectItem value="deadline-asc">Prazo ↑ (mais próximo)</SelectItem>
                  <SelectItem value="deadline-desc">Prazo ↓ (mais distante)</SelectItem>
                </SelectContent>
              </Select>

              <div className="flex items-center gap-1">
                <label className="text-xs text-muted-foreground whitespace-nowrap">De</label>
                <Input
                  type="datetime-local"
                  value={filters.dateFrom}
                  onChange={(e) => setFilter('dateFrom', e.target.value)}
                  className="w-full sm:w-36 bg-secondary border-border text-xs sm:text-sm"
                />
              </div>
              <div className="flex items-center gap-1">
                <label className="text-xs text-muted-foreground whitespace-nowrap">Até</label>
                <Input
                  type="datetime-local"
                  value={filters.dateTo}
                  onChange={(e) => setFilter('dateTo', e.target.value)}
                  className="w-full sm:w-36 bg-secondary border-border text-xs sm:text-sm"
                />
              </div>

              {(filters.dateFrom || filters.dateTo || filters.clientFilter !== 'all' || (filters.areaFilter as string[]).length > 0 || filters.responsibleFilter !== 'all' || filters.statusFilter !== 'all') && (
                <button
                  type="button"
                  onClick={() => {
                    // Mantém a visualização escolhida ao limpar os filtros
                    const groupBy = filters.groupBy || 'status'
                    resetFilters()
                    setFilter('groupBy', groupBy)
                  }}
                  className="text-xs text-muted-foreground hover:text-foreground underline whitespace-nowrap self-center"
                >
                  Limpar filtros
                </button>
              )}
            </div>
          </div>
        </CardContent>
      </Card>
      )}

      {/* Celular: abas para alternar entre as colunas */}
      {(() => {
        const activeId = boardColumns.some((c) => c.id === mobileColumn) ? mobileColumn : boardColumns[0]?.id
        return (
          <div className="sm:hidden -mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
            {boardColumns.map((column) => (
              <button
                key={column.id}
                type="button"
                onClick={() => setMobileColumn(column.id)}
                className={cn(
                  'flex shrink-0 items-center gap-2 rounded-full border px-3 h-9 text-sm whitespace-nowrap transition-colors',
                  column.id === activeId
                    ? 'border-primary bg-primary/10 text-foreground font-medium'
                    : 'border-border bg-secondary text-muted-foreground'
                )}
              >
                <span className={cn('h-2.5 w-2.5 rounded-full', column.color)} />
                {column.title}
                <span className="text-xs text-muted-foreground">{column.demands.length}</span>
              </button>
            ))}
          </div>
        )
      })()}

      {/* Kanban board */}
      <div className="flex gap-4 overflow-x-auto pb-4 items-start">
        {boardColumns.map((column) => {
          const columnDemands = column.demands
          const columnStatus = column.status
          const overdueCount = columnDemands.filter(d => isOverdue(d.deadline, d.status)).length
          const isReorganizing = !!reorganizeModes[column.id]

          return (
            <div
              key={column.id}
              className={cn(
                'flex-shrink-0 w-full sm:w-72',
                column.id !== (boardColumns.some((c) => c.id === mobileColumn) ? mobileColumn : boardColumns[0]?.id) && 'hidden sm:block'
              )}
            >
              <div className="flex items-center gap-2 mb-3 px-1">
                <div className={cn('h-3 w-3 rounded-full', column.color)} />
                <h3 className="font-semibold text-sm truncate" title={column.title}>{column.title}</h3>
                <Badge variant="secondary" className="text-xs">
                  {columnDemands.length}
                </Badge>
                {overdueCount > 0 && column.id !== 'Publicado' && (
                  <Badge variant="destructive" className="text-xs flex items-center gap-1 px-1.5">
                    <AlertTriangle className="h-3 w-3" />
                    {overdueCount}
                  </Badge>
                )}
                <button
                  type="button"
                  onClick={() => toggleReorganize(column.id)}
                  title={isReorganizing ? 'Sair do modo reorganizar' : 'Reorganizar cards'}
                  className={cn(
                    'ml-auto flex items-center gap-1 text-xs px-2 py-1 rounded transition-colors',
                    isReorganizing
                      ? 'bg-primary text-primary-foreground'
                      : 'text-muted-foreground hover:text-foreground hover:bg-secondary'
                  )}
                >
                  <ArrowUpDown className="h-3 w-3" />
                  {isReorganizing ? 'Concluir' : 'Ordenar'}
                </button>
              </div>

              <div
                className="space-y-2 min-h-[160px] rounded-lg bg-secondary/30 p-2"
                onDragOver={isReorganizing || !columnStatus ? undefined : handleDragOver}
                onDrop={isReorganizing || !columnStatus ? undefined : (e) => handleDrop(e, columnStatus)}
              >
                {columnDemands.map((demand) => {
                  const overdue = isOverdue(demand.deadline, demand.status)
                  const isPublished = demand.status === 'Publicado'
                  const isVideo = demand.area === 'Vídeo'
                  const isArte = demand.area === 'Arte'

                  if (isReorganizing) {
                    return (
                      <div
                        key={demand.id}
                        draggable
                        onDragStart={(e) => handleReorderDragStart(e, demand.id)}
                        onDragEnd={() => { setReorderDraggedId(null); setReorderDragOverId(null) }}
                        onDragOver={(e) => handleReorderDragOver(e, demand.id)}
                        onDrop={(e) => handleReorderDrop(e, demand.id)}
                        className={cn(
                          'flex items-center gap-2 bg-card border border-border rounded-md px-3 py-2 cursor-grab active:cursor-grabbing select-none transition-all',
                          reorderDraggedId === demand.id && 'opacity-40',
                          reorderDragOverId === demand.id && reorderDraggedId !== demand.id && 'border-t-2 border-t-primary'
                        )}
                      >
                        <GripVertical className="h-4 w-4 text-muted-foreground shrink-0" />
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium truncate">{demand.name}</p>
                          <p className="text-xs text-muted-foreground truncate">{demand.client_name}</p>
                        </div>
                        {overdue && <AlertTriangle className="h-3 w-3 text-destructive shrink-0" />}
                        {isVideo && <Film className="h-3 w-3 text-chart-2 shrink-0" />}
                        {isArte && <Palette className="h-3 w-3 text-chart-3 shrink-0" />}
                      </div>
                    )
                  }

                  return (
                    <Card
                      key={demand.id}
                      draggable
                      onDragStart={(e) => handleDragStart(e, demand)}
                      onDragEnd={handleDragEnd}
                      onDragOver={(e) => handleCardDragOver(e, demand.id)}
                      className={cn(
                        'bg-card border-border cursor-grab active:cursor-grabbing transition-all hover:border-primary/50',
                        overdue && 'border-destructive/50',
                        draggedItem?.id === demand.id && 'opacity-50',
                        dragOverId === demand.id && draggedItem?.id !== demand.id && 'border-t-2 border-t-primary'
                      )}
                    >
                      <CardContent className="p-3">
                        <div className="flex items-start gap-2">
                          <GripVertical className="h-4 w-4 text-muted-foreground shrink-0 mt-0.5" />
                          <div className="flex-1 min-w-0">

                            {overdue && (
                              <div className="flex items-center gap-1 mb-2 text-xs text-destructive font-medium">
                                <AlertTriangle className="h-3 w-3" />
                                Atrasado
                              </div>
                            )}

                            <button
                              type="button"
                              onClick={() => openDetail(demand)}
                              className="text-left w-full group"
                            >
                              {demand.client_name && (
                                <p className="text-xs font-semibold text-primary mb-1 truncate">
                                  {demand.client_name}
                                </p>
                              )}
                              <div className="flex items-center gap-1.5">
                                {isVideo && <Film className="h-3 w-3 text-chart-2 shrink-0" />}
                                {isArte && <Palette className="h-3 w-3 text-chart-3 shrink-0" />}
                                <p className="font-medium text-sm leading-tight group-hover:text-primary transition-colors">
                                  {demand.name}
                                </p>
                              </div>
                            </button>

                            {demand.description && (
                              <p className="text-xs text-muted-foreground mt-2 line-clamp-2">
                                {demand.description}
                              </p>
                            )}

                            <div className="flex flex-wrap gap-1.5 mt-2">
                              <Badge variant="outline" className={cn('text-xs', areaColors[demand.area])}>
                                {demand.area}
                              </Badge>
                            </div>

                            <div className="flex items-center justify-between mt-3 pt-3 border-t border-border">
                              <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                                <User className="h-3 w-3 shrink-0" />
                                <span className="truncate max-w-[100px]">{demand.responsible_name || 'Não atribuído'}</span>
                              </div>
                              {demand.deadline && (
                                <div className={cn(
                                  'flex items-center gap-1.5 text-xs',
                                  overdue ? 'text-destructive font-medium' : 'text-muted-foreground'
                                )}>
                                  <Calendar className="h-3 w-3" />
                                  <span>{formatDeadline(demand.deadline)}</span>
                                </div>
                              )}
                            </div>

                            <div className="flex items-center gap-1 mt-2 pt-2 border-t border-border">
                              <button
                                type="button"
                                onClick={(e) => handlePublish(e, demand)}
                                title={isPublished ? 'Publicado' : 'Marcar como publicado'}
                                className={cn(
                                  'flex items-center gap-1.5 text-xs px-2 py-1 rounded transition-colors',
                                  isPublished
                                    ? 'text-success bg-success/10 cursor-default'
                                    : 'text-muted-foreground hover:text-success hover:bg-success/10'
                                )}
                              >
                                <div className={cn(
                                  'h-4 w-4 border-2 rounded flex items-center justify-center shrink-0',
                                  isPublished ? 'bg-success border-success' : 'border-muted-foreground'
                                )}>
                                  {isPublished && <Check className="h-3 w-3 text-white" />}
                                </div>
                                {isPublished ? 'Feito' : 'Marcar como feito'}
                              </button>

                              {demand.status === 'A Fazer' && (
                                <button
                                  type="button"
                                  onClick={(e) => handleStart(e, demand)}
                                  title="Mover para Fazendo"
                                  className="flex items-center gap-1 text-xs px-2 py-1 rounded text-muted-foreground hover:text-warning hover:bg-warning/10 transition-colors"
                                >
                                  <Play className="h-3 w-3" />
                                  Começar
                                </button>
                              )}

                              <DemandFormDialog
                                demand={demand}
                                onSuccess={loadData}
                                trigger={
                                  <button type="button" className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground p-1 rounded hover:bg-secondary ml-auto">
                                    <Pencil className="h-3 w-3" />
                                  </button>
                                }
                              />
                              <DeleteDialog
                                title="Excluir Demanda"
                                description={`Tem certeza que deseja excluir "${demand.name}"? Esta ação não pode ser desfeita.`}
                                onConfirm={() => deleteDemand(demand.id)}
                                onSuccess={loadData}
                                trigger={
                                  <button type="button" className="flex items-center gap-1 text-xs text-destructive hover:text-destructive p-1 rounded hover:bg-destructive/10">
                                    <Trash2 className="h-3 w-3" />
                                  </button>
                                }
                              />
                            </div>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  )
                })}

                {columnDemands.length === 0 && (
                  <div className="flex items-center justify-center h-32 text-sm text-muted-foreground">
                    Nenhuma demanda
                  </div>
                )}
              </div>
            </div>
          )
        })}

        {boardColumns.length === 0 && (
          <div className="flex items-center justify-center w-full h-32 text-sm text-muted-foreground">
            Nenhuma demanda com os filtros atuais
          </div>
        )}
      </div>
    </>
  )
}
