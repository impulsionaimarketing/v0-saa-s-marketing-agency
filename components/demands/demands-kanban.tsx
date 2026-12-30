'use client'

import React, { useState, useEffect, useMemo, useTransition, useRef } from 'react'
import { Button } from '@/components/ui/button'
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
import { ArrowDown, ArrowUp, Plus, Search, GripVertical, Loader2, Pause, Pencil, Play, Trash2, ChevronDown, Check, AlertTriangle, Film, Palette, ExternalLink, Clock, ArrowUpDown, SlidersHorizontal } from 'lucide-react'
import { getDemands, updateDemandStatus, deleteDemand, type Demand } from '@/lib/data/demands'
import { getClients } from '@/lib/data/clients'
import { getUsers } from '@/lib/data/users'
import { getVideoScriptByDemandId, type VideoScript } from '@/lib/data/video-scripts'
import { getArteBriefByDemandId, type ArteBrief } from '@/lib/data/arte-briefs'
import {
  BOARD_CLASS,
  BoardChips,
  COLUMN_CLASS,
  SectionTitle,
  Segmented,
  StatusTag,
  useSnapBoard,
} from '@/components/shared/screen-kit'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { DEMAND_FILTERS_KEY, DEMAND_FILTER_DEFAULTS } from '@/lib/demand-filters'
import { toast } from 'sonner'
import { DemandFormDialog } from './demand-form-dialog'
import { DeleteDialog } from '@/components/shared/delete-dialog'
import { cn } from '@/lib/utils'
import { deadlineTime, parseDay, withTime } from '@/lib/day'
import { useAuth } from '@/lib/hooks/use-auth'
import { usePersistedFilters } from '@/lib/hooks/use-persisted-filters'
import { useIsNarrow } from '@/lib/hooks/use-is-narrow'
import { useDragScroll } from '@/lib/hooks/use-drag-scroll'

type DemandStatus = Demand['status']

const columns: { id: DemandStatus; title: string }[] = [
  { id: 'A Fazer', title: 'A Fazer' },
  { id: 'Em Produção', title: 'Fazendo' },
  { id: 'Publicado', title: 'Feito' },
]

// Colunas longas (Feito passa de 180) abrem aos poucos
const PAGE_SIZE = 20

const areaColors: Record<string, string> = {
  'Arte': 'bg-chart-3/10 text-chart-3 border-chart-3/20',
  'Vídeo': 'bg-chart-2/10 text-chart-2 border-chart-2/20',
  'Tráfego': 'bg-primary/10 text-primary border-primary/20',
  'Comunicação': 'bg-chart-4/10 text-chart-4 border-chart-4/20',
}

// Azul = em andamento; vermelho fica para atraso, âmbar para hoje e verde para feito
const DOING_CARD = 'border-chart-2/50 bg-chart-2/15'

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

function agendaTitle(key: string, todayKey: string): string {
  const [year, month, day] = key.split('-').map(Number)
  const text = new Date(year, month - 1, day).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })
  return key === todayKey ? `Hoje, ${day}` : text.charAt(0).toUpperCase() + text.slice(1)
}

// ─── Detail Modal ────────────────────────────────────────────────────────────
function DemandDetailModal({
  demand,
  open,
  onClose,
  onStatus,
  onEdit,
  onDelete,
}: {
  demand: Demand | null
  open: boolean
  onClose: () => void
  onStatus: (status: DemandStatus) => void
  onEdit: () => void
  onDelete: () => void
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
          <Segmented
            label="Etapa"
            value={demand.status}
            onChange={onStatus}
            options={columns.map((column) => ({ value: column.id, label: column.title }))}
          />
          <div className="grid grid-cols-2 gap-2">
            <Button variant="outline" onClick={onEdit}>
              <Pencil className="h-4 w-4" />
              Editar
            </Button>
            <Button variant="outline" className="text-destructive hover:text-destructive" onClick={onDelete}>
              <Trash2 className="h-4 w-4" />
              Excluir
            </Button>
          </div>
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
                  ? withTime(parseDay(demand.deadline).toLocaleDateString('pt-BR'), demand.deadline)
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

  const [filters, setFilter, resetFilters] = usePersistedFilters(DEMAND_FILTERS_KEY, DEMAND_FILTER_DEFAULTS)

  const [areaDropdownOpen, setAreaDropdownOpen] = useState(false)
  const [filtersOpen, setFiltersOpen] = useState(false)
  const isMobile = useIsNarrow()
  const [editingDemand, setEditingDemand] = useState<Demand | null>(null)
  const [deletingDemand, setDeletingDemand] = useState<Demand | null>(null)
  const [limits, setLimits] = useState<Record<string, number>>({})
  const { boardRef, active: activeColumn, goTo, onScroll } = useSnapBoard()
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

  const changeStatus = (demand: Demand, status: DemandStatus, withUndo = true) => {
    const previous = demand.status
    if (previous === status) return
    setDemandItems((prev) => prev.map((d) => (d.id === demand.id ? { ...d, status } : d)))
    startTransition(async () => {
      try {
        await updateDemandStatus(demand.id, status)
        toast.success(
          `Foi para ${columns.find((column) => column.id === status)?.title}`,
          withUndo
            ? { action: { label: 'Desfazer', onClick: () => changeStatus({ ...demand, status }, previous, false) } }
            : undefined,
        )
      } catch {
        toast.error('Não consegui mudar a etapa. Tente de novo.')
        loadData()
      }
    })
  }

  const moveInList = (list: Demand[], index: number, step: -1 | 1) => {
    const from = list[index]
    const to = list[index + step]
    if (!from || !to) return
    setDemandItems((prev) => {
      const items = [...prev]
      const a = items.findIndex((d) => d.id === from.id)
      const b = items.findIndex((d) => d.id === to.id)
      if (a === -1 || b === -1) return prev
      ;[items[a], items[b]] = [items[b], items[a]]
      return items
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
        // Os campos trazem hora; a comparação é só por dia, incluindo o primeiro e o último
        if (dateFrom && demandKey < dateFrom.slice(0, 10)) matchesDate = false
        if (dateTo && demandKey > dateTo.slice(0, 10)) matchesDate = false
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
        status: undefined as DemandStatus | undefined,
        // Pendentes primeiro, feitos no fim da coluna
        demands: [
          ...group.demands.filter((d) => d.status === 'A Fazer'),
          ...group.demands.filter((d) => d.status === 'Em Produção'),
          ...group.demands.filter((d) => !['A Fazer', 'Em Produção', 'Publicado'].includes(d.status)),
          ...group.demands.filter((d) => d.status === 'Publicado'),
        ],
      }))
  }, [sortedDemands, clients, filters.groupBy, filters.clientFilter])

  // Agenda: só o que está em aberto, separado por dia
  const agendaDays = useMemo(() => {
    const byDay = new Map<string, Demand[]>()
    // Sem ordenação escolhida, cada dia segue o horário
    const list = filters.sortOption === 'none'
      ? [...sortedDemands].sort((a, b) => (a.deadline || '').localeCompare(b.deadline || ''))
      : sortedDemands
    for (const demand of list) {
      if (demand.status === 'Publicado') continue
      const key = isOverdue(demand.deadline, demand.status)
        ? 'atrasadas'
        : (demand.deadline && toLocalDateKey(demand.deadline)) || 'sem-prazo'
      byDay.set(key, [...(byDay.get(key) || []), demand])
    }
    const order = (key: string) => (key === 'atrasadas' ? '0' : key === 'sem-prazo' ? '9999-99-99' : key)
    return [...byDay.entries()].sort(([a], [b]) => order(a).localeCompare(order(b)))
  }, [sortedDemands, filters.sortOption])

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

  const clearFilters = () => {
    // Mantém a visualização escolhida ao limpar os filtros
    const groupBy = filters.groupBy || 'status'
    resetFilters()
    setFilter('groupBy', groupBy)
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    )
  }

  const filterFields = (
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
          <SelectTrigger className="w-full sm:w-36 bg-secondary border-border text-sm">
            <SelectValue placeholder="Cliente" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todos os clientes</SelectItem>
            {clients.map((c) => (
              <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
            ))}
          </SelectContent>
        </Select>

        <div className="relative">
          <button
            type="button"
            onClick={() => setAreaDropdownOpen(!areaDropdownOpen)}
            className="inline-flex items-center justify-between w-full sm:w-32 px-3 h-11 sm:h-9 bg-secondary border border-border rounded-md text-sm hover:bg-secondary/80 transition-colors"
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
          <SelectTrigger className="w-full sm:w-36 bg-secondary border-border text-sm">
            <SelectValue placeholder="Responsável" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Toda a equipe</SelectItem>
            {users.map((u) => (
              <SelectItem key={u.id} value={u.id}>{u.name}</SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={filters.statusFilter as string} onValueChange={(v) => setFilter('statusFilter', v)}>
          <SelectTrigger className="w-full sm:w-36 bg-secondary border-border text-sm">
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
          <SelectTrigger className="w-full sm:w-40 bg-secondary border-border text-sm">
            <SelectValue placeholder="Ordenar por" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="none">Sem ordenação</SelectItem>
            <SelectItem value="deadline-asc">Prazo ↑ (mais próximo)</SelectItem>
            <SelectItem value="deadline-desc">Prazo ↓ (mais distante)</SelectItem>
          </SelectContent>
        </Select>

        <div className="col-span-2 flex items-center gap-2 sm:col-span-1 sm:gap-1">
          <label className="w-7 text-xs sm:w-auto text-muted-foreground whitespace-nowrap">De</label>
          <Input
            type="datetime-local"
            value={filters.dateFrom}
            onChange={(e) => setFilter('dateFrom', e.target.value)}
            className="w-full sm:w-36 bg-secondary border-border text-xs sm:text-sm"
          />
        </div>
        <div className="col-span-2 flex items-center gap-2 sm:col-span-1 sm:gap-1">
          <label className="w-7 text-xs sm:w-auto text-muted-foreground whitespace-nowrap">Até</label>
          <Input
            type="datetime-local"
            value={filters.dateTo}
            onChange={(e) => setFilter('dateTo', e.target.value)}
            className="w-full sm:w-36 bg-secondary border-border text-xs sm:text-sm"
          />
        </div>

        {activeFilterCount > 0 && (
          <button
            type="button"
            onClick={clearFilters}
            className="hidden self-center whitespace-nowrap text-xs text-muted-foreground underline hover:text-foreground sm:block"
          >
            Limpar filtros
          </button>
        )}
      </div>
    </div>
  )

  const view = filters.groupBy || 'status'
  const todayKey = toLocalDateKey(new Date().toISOString())

  const renderCard = (demand: Demand) => {
    const overdue = isOverdue(demand.deadline, demand.status)
    const done = demand.status === 'Publicado'
    return (
      <div
        key={demand.id}
        draggable
        onDragStart={(e) => handleDragStart(e, demand)}
        onDragEnd={handleDragEnd}
        onDragOver={(e) => handleCardDragOver(e, demand.id)}
        className={cn(
          'overflow-hidden rounded-xl border bg-card transition-all hover:border-primary/50 sm:cursor-grab sm:active:cursor-grabbing',
          demand.status === 'Em Produção' && DOING_CARD,
          draggedItem?.id === demand.id && 'opacity-50',
          dragOverId === demand.id && draggedItem?.id !== demand.id && 'border-t-2 border-t-primary'
        )}
      >
        <button type="button" onClick={() => openDetail(demand)} className="block w-full p-3 text-left">
          <span className={cn('block font-semibold leading-snug', done && 'text-muted-foreground line-through')}>{demand.name}</span>
          {view !== 'cliente' && (
            <span className="block truncate text-sm text-muted-foreground">{demand.client_name || 'Sem cliente'}</span>
          )}
          {demand.description && (
            <span className="mt-1 line-clamp-2 text-sm text-muted-foreground">{demand.description}</span>
          )}
          <span className="mt-2 flex flex-wrap items-center gap-1.5">
            <StatusTag>{demand.area}</StatusTag>
            {done ? (
              <StatusTag tone="success">Feito</StatusTag>
            ) : demand.deadline ? (
              <StatusTag tone={overdue ? 'danger' : toLocalDateKey(demand.deadline) === todayKey ? 'warning' : 'neutral'}>
                {withTime(
                  overdue ? `Atrasada, ${formatDeadline(demand.deadline)}` : toLocalDateKey(demand.deadline) === todayKey ? 'Hoje' : formatDeadline(demand.deadline),
                  demand.deadline,
                )}
              </StatusTag>
            ) : null}
            <span className="ml-auto max-w-[8rem] truncate text-sm text-muted-foreground">
              {demand.responsible_name || 'Não atribuído'}
            </span>
          </span>
        </button>
        <div className="flex divide-x divide-border border-t">
          {demand.status === 'A Fazer' && (
            <button type="button" onClick={() => changeStatus(demand, 'Em Produção')} className="h-11 flex-1 text-sm font-semibold hover:bg-secondary sm:h-9">
              Começar
            </button>
          )}
          <button
            type="button"
            onClick={() => changeStatus(demand, done ? 'A Fazer' : 'Publicado')}
            className="h-11 flex-1 text-sm font-semibold hover:bg-secondary sm:h-9"
          >
            {done ? 'Reabrir' : 'Marcar feito'}
          </button>
          <button type="button" aria-label={`Editar ${demand.name}`} onClick={() => setEditingDemand(demand)} className="hidden w-9 items-center justify-center text-muted-foreground hover:bg-secondary hover:text-foreground sm:flex">
            <Pencil className="h-3.5 w-3.5" />
          </button>
          <button type="button" aria-label={`Excluir ${demand.name}`} onClick={() => setDeletingDemand(demand)} className="hidden w-9 items-center justify-center text-destructive hover:bg-destructive/10 sm:flex">
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    )
  }

  const renderAgendaRow = (demand: Demand, late: boolean) => {
    const doing = demand.status === 'Em Produção'
    const time = deadlineTime(demand.deadline)
    return (
      <li
        key={demand.id}
        className={cn('-mx-3 flex min-h-16 items-center gap-1 px-3 py-2 transition-colors', doing && 'bg-chart-2/15')}
      >
        <button
          type="button"
          aria-label={`Marcar "${demand.name}" como feita`}
          title="Marcar como feita"
          onClick={() => changeStatus(demand, 'Publicado')}
          className="group -ml-2.5 flex h-11 w-11 shrink-0 items-center justify-center"
        >
          <span className="flex h-6 w-6 items-center justify-center rounded-full border-2 border-muted-foreground text-transparent transition-colors group-hover:border-success group-hover:text-success">
            <Check className="h-3.5 w-3.5" />
          </span>
        </button>
        <button type="button" onClick={() => openDetail(demand)} className="min-w-0 flex-1 text-left">
          <span className="line-clamp-2 font-semibold leading-snug">{demand.name}</span>
          <span className="block truncate text-sm text-muted-foreground">
            {demand.client_name || 'Sem cliente'}, {demand.responsible_name || 'não atribuída'}
          </span>
        </button>
        <span className="flex shrink-0 flex-col items-end gap-1">
          {late ? (
            <StatusTag tone="danger">{withTime(formatDeadline(demand.deadline), demand.deadline)}</StatusTag>
          ) : (
            time && <span className="text-sm font-semibold">{time}</span>
          )}
          {doing && <StatusTag className="bg-chart-2/15 text-chart-2">Fazendo</StatusTag>}
        </span>
        <button
          type="button"
          aria-label={doing ? `Voltar "${demand.name}" para A Fazer` : `Marcar "${demand.name}" como fazendo`}
          title={doing ? 'Voltar para A Fazer' : 'Marcar como fazendo'}
          onClick={() => changeStatus(demand, doing ? 'A Fazer' : 'Em Produção')}
          className={cn(
            '-mr-2.5 flex h-11 w-11 shrink-0 items-center justify-center transition-colors',
            doing ? 'text-chart-2' : 'text-muted-foreground hover:text-foreground',
          )}
        >
          {doing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
        </button>
      </li>
    )
  }

  return (
    <>
      <DemandDetailModal
        demand={selectedDemand}
        open={detailOpen}
        onClose={() => setDetailOpen(false)}
        onStatus={(status) => {
          setDetailOpen(false)
          if (selectedDemand) changeStatus(selectedDemand, status)
        }}
        onEdit={() => {
          setDetailOpen(false)
          setEditingDemand(selectedDemand)
        }}
        onDelete={() => {
          setDetailOpen(false)
          setDeletingDemand(selectedDemand)
        }}
      />

      {editingDemand && (
        <DemandFormDialog
          key={editingDemand.id}
          demand={editingDemand}
          open
          onOpenChange={(open) => !open && setEditingDemand(null)}
          onSuccess={() => {
            setEditingDemand(null)
            loadData()
          }}
        />
      )}

      <DeleteDialog
        title="Excluir Demanda"
        description={`Tem certeza que deseja excluir "${deletingDemand?.name}"? Esta ação não pode ser desfeita.`}
        open={!!deletingDemand}
        onOpenChange={(open) => !open && setDeletingDemand(null)}
        onConfirm={async () => {
          if (deletingDemand) await deleteDemand(deletingDemand.id)
        }}
        onSuccess={loadData}
      />

      {/* Visão + filtros + nova demanda */}
      <div className="flex items-center gap-2">
        <Segmented
          label="Visão"
          className="flex-1 sm:flex-none"
          value={view}
          onChange={(value) => {
            setFilter('groupBy', value)
            goTo(0, false)
          }}
          options={[
            { value: 'status', label: 'Status' },
            { value: 'cliente', label: 'Cliente' },
            { value: 'agenda', label: 'Agenda' },
          ]}
        />
        <button
          type="button"
          onClick={() => setFiltersOpen((v) => !v)}
          className="relative flex h-12 w-12 shrink-0 items-center justify-center gap-2 rounded-xl bg-secondary text-sm font-semibold transition-colors hover:bg-accent sm:h-10 sm:w-auto sm:px-4"
          aria-expanded={filtersOpen}
          aria-label={activeFilterCount > 0 ? `Filtros, ${activeFilterCount} ativos` : 'Filtros'}
        >
          <SlidersHorizontal className="h-5 w-5 sm:h-4 sm:w-4" />
          <span className="hidden sm:inline">Filtros</span>
          {activeFilterCount > 0 && (
            <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-foreground px-1 text-xs font-bold text-background sm:static">
              {activeFilterCount}
            </span>
          )}
        </button>
        <div className="ml-auto hidden sm:block">
          <DemandFormDialog
            onSuccess={loadData}
            trigger={
              <Button className="gap-2">
                <Plus className="h-4 w-4" />
                Nova Demanda
              </Button>
            }
          />
        </div>
        <div className="sm:hidden">
          <DemandFormDialog
            onSuccess={loadData}
            trigger={
              <Button size="icon" className="h-12 w-12 rounded-xl" aria-label="Nova demanda">
                <Plus className="h-5 w-5" />
              </Button>
            }
          />
        </div>
      </div>

      {activeFilterCount > 0 && (
        <div className="-my-2 flex items-center justify-between gap-3 text-sm text-muted-foreground sm:hidden">
          <span>{sortedDemands.length} {sortedDemands.length === 1 ? 'demanda' : 'demandas'} com os filtros</span>
          <button type="button" onClick={clearFilters} className="min-h-11 font-semibold text-foreground">Limpar</button>
        </div>
      )}

      {/* Filtros: painel no computador, folha de baixo no celular */}
      {filtersOpen && <div className="hidden rounded-2xl border bg-card p-4 sm:block">{filterFields}</div>}
      <Sheet open={filtersOpen && isMobile} onOpenChange={setFiltersOpen}>
        <SheetContent side="bottom" className="max-h-[88dvh] overflow-y-auto rounded-t-3xl">
          <SheetHeader className="pb-0">
            <SheetTitle className="font-display text-xl">Filtros</SheetTitle>
            <SheetDescription>
              {sortedDemands.length} de {demandItems.length} demandas
            </SheetDescription>
          </SheetHeader>
          <div className="px-4">{filterFields}</div>
          <div className="grid grid-cols-2 gap-2 p-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))]">
            <Button variant="outline" onClick={clearFilters}>Limpar</Button>
            <Button onClick={() => setFiltersOpen(false)}>Ver demandas</Button>
          </div>
        </SheetContent>
      </Sheet>

      {view === 'agenda' && (
        <div className="max-w-3xl space-y-5">
          {agendaDays.length === 0 && (
            <p className="py-10 text-center text-sm text-muted-foreground">Nenhuma demanda em aberto com os filtros atuais</p>
          )}
          {agendaDays.map(([key, list]) => (
            <section key={key}>
              <SectionTitle aside={list.length}>
                {key === 'atrasadas' ? 'Atrasadas' : key === 'sem-prazo' ? 'Sem prazo' : agendaTitle(key, todayKey)}
              </SectionTitle>
              <ul className="divide-y divide-border">{list.map((demand) => renderAgendaRow(demand, key === 'atrasadas'))}</ul>
            </section>
          ))}
        </div>
      )}

      {view !== 'agenda' && (
        <BoardChips
          items={boardColumns.map((column) => ({
            id: column.id,
            label: column.title,
            count: view === 'cliente' ? column.demands.filter((d) => d.status !== 'Publicado').length : column.demands.length,
          }))}
          active={activeColumn}
          onSelect={goTo}
        />
      )}

      {/* Kanban board */}
      {view !== 'agenda' && (
      <div ref={boardRef} onScroll={onScroll} className={BOARD_CLASS}>
        {boardColumns.map((column) => {
          const columnDemands = column.demands
          const columnStatus = column.status
          const overdueCount = columnDemands.filter(d => isOverdue(d.deadline, d.status)).length
          const isReorganizing = !!reorganizeModes[column.id]
          const limit = limits[column.id] || PAGE_SIZE
          const visible = columnDemands.slice(0, limit)

          return (
            <section key={column.id} className={COLUMN_CLASS}>
              <div className="mb-2 flex min-h-9 items-center gap-2 px-1">
                <h2 className="truncate text-[15px] font-bold" title={column.title}>{column.title}</h2>
                <span className="text-[15px] text-muted-foreground">{columnDemands.length}</span>
                {overdueCount > 0 && column.id !== 'Publicado' && (
                  <StatusTag tone="danger">{overdueCount} {overdueCount === 1 ? 'atrasada' : 'atrasadas'}</StatusTag>
                )}
                <button
                  type="button"
                  onClick={() => toggleReorganize(column.id)}
                  aria-label={isReorganizing ? `Concluir ordem de ${column.title}` : `Reordenar ${column.title}`}
                  title={isReorganizing ? 'Sair do modo reorganizar' : 'Reorganizar cards'}
                  className={cn(
                    'ml-auto flex h-9 min-w-9 shrink-0 items-center justify-center gap-1 rounded-lg px-2 text-xs font-semibold transition-colors',
                    isReorganizing
                      ? 'bg-primary text-primary-foreground'
                      : 'text-muted-foreground hover:text-foreground hover:bg-secondary'
                  )}
                >
                  <ArrowUpDown className="h-4 w-4" />
                  {isReorganizing && 'Concluir'}
                </button>
              </div>

              <div
                className="min-h-[120px] space-y-2"
                onDragOver={isReorganizing || !columnStatus ? undefined : handleDragOver}
                onDrop={isReorganizing || !columnStatus ? undefined : (e) => handleDrop(e, columnStatus)}
              >
                {visible.map((demand, index) => {
                  const startsGroup = view === 'cliente' && !isReorganizing && demand.status !== visible[index - 1]?.status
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
                          'flex items-center gap-1 rounded-xl border bg-card py-1 pl-3 pr-1 select-none transition-all sm:cursor-grab sm:active:cursor-grabbing',
                          reorderDraggedId === demand.id && 'opacity-40',
                          reorderDragOverId === demand.id && reorderDraggedId !== demand.id && 'border-t-2 border-t-primary'
                        )}
                      >
                        <GripVertical className="hidden h-4 w-4 shrink-0 text-muted-foreground sm:block" />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold">{demand.name}</p>
                          <p className="truncate text-xs text-muted-foreground">{demand.client_name}</p>
                        </div>
                        <button type="button" disabled={index === 0} aria-label={`Subir ${demand.name}`} onClick={() => moveInList(columnDemands, index, -1)} className="flex h-11 w-10 items-center justify-center disabled:opacity-30">
                          <ArrowUp className="h-4 w-4" />
                        </button>
                        <button type="button" disabled={index === columnDemands.length - 1} aria-label={`Descer ${demand.name}`} onClick={() => moveInList(columnDemands, index, 1)} className="flex h-11 w-10 items-center justify-center disabled:opacity-30">
                          <ArrowDown className="h-4 w-4" />
                        </button>
                      </div>
                    )
                  }

                  return (
                    <React.Fragment key={demand.id}>
                      {startsGroup && (
                        <h3 className="px-1 pt-1 text-sm font-semibold text-muted-foreground">
                          {columns.find((c) => c.id === demand.status)?.title || demand.status}{' '}
                          ({columnDemands.filter((d) => d.status === demand.status).length})
                        </h3>
                      )}
                      {renderCard(demand)}
                    </React.Fragment>
                  )
                })}

                {columnDemands.length > limit && (
                  <button
                    type="button"
                    onClick={() => setLimits((prev) => ({ ...prev, [column.id]: limit + PAGE_SIZE }))}
                    className="h-11 w-full rounded-xl border text-sm font-semibold hover:bg-secondary"
                  >
                    Ver mais ({columnDemands.length - limit})
                  </button>
                )}

                {columnDemands.length === 0 && (
                  <p className="px-1 py-8 text-center text-sm text-muted-foreground">Nenhuma demanda</p>
                )}
              </div>
            </section>
          )
        })}

        {boardColumns.length === 0 && (
          <p className="w-full py-10 text-center text-sm text-muted-foreground">Nenhuma demanda com os filtros atuais</p>
        )}
      </div>
      )}
    </>
  )
}
