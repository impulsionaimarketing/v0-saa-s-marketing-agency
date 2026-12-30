'use client'

import { ResponsibleBadge } from './responsible-select'
import React, { useEffect, useMemo, useRef, useState, useTransition } from 'react'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  Search,
  X,
  Loader2,
  Pencil,
  Trash2,
  Plus,
  Phone,
  Mail,
  Building2,
  MoreVertical,
  ExternalLink,
  Calendar,
  Check,
  ChevronRight,
  MessageCircle,
} from 'lucide-react'
import {
  getCRMCards,
  updateCRMCardStatus,
  deleteCRMLead,
} from '@/lib/data/crm-leads'
import { getClientById, type Client } from '@/lib/data/clients'
import { ClientFormDialog } from '@/components/clients/client-form-dialog'
import {
  type CRMCard,
  type CRMStatus,
  CRM_STATUS_CONFIG,
  CRM_COLUMNS,
  CRM_TO_CONTRACT_STATUS,
  CRM_SERVICES,
  formatCurrencyBRL,
} from '@/lib/data/crm-config'
import {
  BOARD_CLASS,
  BoardChips,
  COLUMN_CLASS,
  FilterPill,
  useSnapBoard,
} from '@/components/shared/screen-kit'
import { CRMLeadFormDialog, CRMLeadFormDialogControlled } from './crm-lead-form-dialog'
import { DeleteDialog } from '@/components/shared/delete-dialog'
import { cn } from '@/lib/utils'
import { useDragScroll } from '@/lib/hooks/use-drag-scroll'
import { toast } from 'sonner'

// ─── Lead Detail Modal ────────────────────────────────────────────────────────
function LeadDetailModal({
  lead,
  open,
  onClose,
  onEdit,
  onDelete,
  onMove,
}: {
  lead: CRMCard | null
  open: boolean
  onClose: () => void
  onEdit: () => void
  onDelete: () => void
  onMove: (status: CRMStatus) => void
}) {
  // Fechar contrato cria um cliente de verdade, então pede um segundo toque
  const [confirmingContract, setConfirmingContract] = useState(false)

  useEffect(() => {
    if (!open) setConfirmingContract(false)
  }, [open])

  if (!lead) return null

  const digits = lead.phone?.replace(/\D/g, '')
  const canMoveTo = (status: CRMStatus) => lead.entity === 'lead' || !!CRM_TO_CONTRACT_STATUS[status]
  const pick = (status: CRMStatus) => {
    if (lead.entity === 'lead' && status === 'contrato_ativo' && !confirmingContract) {
      setConfirmingContract(true)
      return
    }
    onMove(status)
  }

  const statusConfig = CRM_STATUS_CONFIG[lead.status]
  const isClient = lead.entity === 'client'

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <div className="flex items-start justify-between gap-3 pr-6">
            <div className="flex-1 min-w-0">
              <DialogTitle className="text-left leading-tight">{lead.name}</DialogTitle>
              <div className="flex flex-wrap items-center gap-2 mt-2">
                <Badge variant="outline" className={cn('text-xs', statusConfig.color)}>
                  {statusConfig.label}
                </Badge>
                {isClient && (
                  <Badge variant="outline" className="text-xs bg-primary/10 text-primary border-primary/30">
                    Cliente
                  </Badge>
                )}
              </div>
            </div>
            <div className="flex gap-2">
              <Button variant="outline" size="icon" aria-label="Editar" onClick={onEdit}>
                <Pencil className="h-4 w-4" />
              </Button>
              {!isClient && (
                <Button variant="outline" size="icon" aria-label="Excluir" className="text-destructive hover:text-destructive" onClick={onDelete}>
                  <Trash2 className="h-4 w-4" />
                </Button>
              )}
            </div>
          </div>
        </DialogHeader>

        <div className="space-y-4 mt-2">
          {digits && (
            <div className="grid grid-cols-2 gap-2">
              <Button asChild>
                <a href={`https://wa.me/${digits}`} target="_blank" rel="noopener noreferrer">
                  <MessageCircle className="h-4 w-4" />
                  WhatsApp
                </a>
              </Button>
              <Button asChild variant="outline">
                <a href={`tel:+${digits}`}>
                  <Phone className="h-4 w-4" />
                  Ligar
                </a>
              </Button>
            </div>
          )}

          <div>
            <p className="mb-1 text-sm font-bold">Mover para</p>
            <div className="divide-y divide-border">
              {CRM_COLUMNS.filter((column) => canMoveTo(column.id)).map((column) => {
                const current = column.id === lead.status
                const confirming = confirmingContract && column.id === 'contrato_ativo'
                return (
                  <button
                    key={column.id}
                    type="button"
                    disabled={current}
                    onClick={() => pick(column.id)}
                    className="flex min-h-12 w-full items-center gap-3 py-2 text-left text-sm font-medium enabled:hover:text-brand disabled:text-muted-foreground"
                  >
                    <span className="flex-1">
                      {column.title}
                      {confirming && (
                        <span className="block text-xs font-normal text-warning">
                          Isso cria o cliente na aba Clientes. Toque de novo para confirmar.
                        </span>
                      )}
                    </span>
                    {current ? (
                      <span className="flex items-center gap-1 text-xs"><Check className="h-4 w-4" />Etapa atual</span>
                    ) : (
                      <ChevronRight className="h-4 w-4 text-muted-foreground" />
                    )}
                  </button>
                )
              })}
            </div>
          </div>

          {/* Contact Info */}
          <div className="grid grid-cols-2 gap-3 text-sm">
            {lead.company && (
              <div>
                <p className="text-xs text-muted-foreground mb-1">Empresa</p>
                <p className="font-medium flex items-center gap-1">
                  <Building2 className="h-3 w-3 text-muted-foreground" />
                  {lead.company}
                </p>
              </div>
            )}
            {lead.phone && (
              <div>
                <p className="text-xs text-muted-foreground mb-1">Telefone</p>
                <a
                  href={`https://wa.me/${lead.phone.replace(/\D/g, '')}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-medium flex items-center gap-1 text-primary hover:underline"
                >
                  <Phone className="h-3 w-3" />
                  {lead.phone}
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            )}
            {lead.email && (
              <div>
                <p className="text-xs text-muted-foreground mb-1">E-mail</p>
                <a
                  href={`mailto:${lead.email}`}
                  className="font-medium flex items-center gap-1 text-primary hover:underline"
                >
                  <Mail className="h-3 w-3" />
                  {lead.email}
                </a>
              </div>
            )}
            {lead.source && (
              <div>
                <p className="text-xs text-muted-foreground mb-1">Origem</p>
                <p className="font-medium">{lead.source}</p>
              </div>
            )}
            {(lead.recurringValue || 0) > 0 && (
              <div>
                <p className="text-xs text-muted-foreground mb-1">Valor recorrente (mês)</p>
                <p className="font-semibold text-primary">{formatCurrencyBRL(lead.recurringValue || 0)}</p>
              </div>
            )}
            {(lead.specificValue || 0) > 0 && (
              <div>
                <p className="text-xs text-muted-foreground mb-1">Valor específico (pontual)</p>
                <p className="font-semibold text-primary">{formatCurrencyBRL(lead.specificValue || 0)}</p>
              </div>
            )}
            {!isClient && (
              <div>
                <p className="text-xs text-muted-foreground mb-1">Responsável</p>
                <ResponsibleBadge name={lead.responsible_name} className="text-sm" />
              </div>
            )}
            <div>
              <p className="text-xs text-muted-foreground mb-1">Criado em</p>
              <p className="font-medium flex items-center gap-1">
                <Calendar className="h-3 w-3 text-muted-foreground" />
                {new Date(lead.created_at).toLocaleDateString('pt-BR')}
              </p>
            </div>
          </div>

          {lead.notes && (
            <div>
              <p className="text-xs text-muted-foreground mb-1">Observações</p>
              <p className="text-sm whitespace-pre-wrap bg-secondary/40 rounded-md p-3">
                {lead.notes}
              </p>
            </div>
          )}

          {lead.clientServices && lead.clientServices.length > 0 && (
            <div>
              <p className="text-xs text-muted-foreground mb-1">Serviços contratados</p>
              <div className="space-y-1.5">
                {lead.clientServices.map((svc) => (
                  <div key={svc.name} className="flex items-center justify-between gap-2 rounded-md bg-secondary/40 px-3 py-2 text-sm">
                    <span className="min-w-0 truncate">
                      {svc.kind === 'recorrente' ? '↻ ' : ''}{svc.name}
                      <span className="ml-2 text-xs text-muted-foreground">
                        {svc.kind === 'recorrente' ? 'Recorrente' : 'Específico'}
                      </span>
                    </span>
                    <span className="font-semibold text-primary shrink-0">
                      {formatCurrencyBRL(svc.value)}{svc.kind === 'recorrente' ? '/mês' : ''}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {!lead.clientServices?.length && lead.services && lead.services.length > 0 && (
            <div>
              <p className="text-xs text-muted-foreground mb-1">Serviços desejados</p>
              <div className="flex flex-wrap gap-1.5">
                {lead.services.map((service) => (
                  <Badge
                    key={service}
                    variant="outline"
                    className="text-xs bg-primary/10 text-primary border-primary/30"
                  >
                    {service}
                  </Badge>
                ))}
              </div>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}

// ─── Lead Card ────────────────────────────────────────────────────────────────
function LeadCard({
  lead,
  onDragStart,
  onDragEnd,
  onDragOver,
  isDragging,
  isDragOver,
  onClick,
  onEdit,
  onDelete,
}: {
  lead: CRMCard
  onDragStart: (e: React.DragEvent) => void
  onDragEnd: () => void
  onDragOver: (e: React.DragEvent) => void
  isDragging: boolean
  isDragOver: boolean
  onClick: () => void
  onEdit: () => void
  onDelete: () => void
}) {
  const isClient = lead.entity === 'client'
  const digits = lead.phone?.replace(/\D/g, '')
  return (
    <div
      draggable
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      onDragOver={onDragOver}
      className={cn(
        'rounded-xl border bg-card p-3 transition-all hover:border-primary/50 sm:cursor-grab',
        isDragging && 'opacity-50 rotate-2 scale-105',
        isDragOver && 'border-primary border-2'
      )}
    >
      <div className="flex items-start gap-1">
        <button type="button" onClick={onClick} className="min-h-11 min-w-0 flex-1 text-left">
          <span className="block font-semibold leading-snug">{lead.name}</span>
          {lead.company && !isClient && (
            <span className="block truncate text-sm text-muted-foreground">{lead.company}</span>
          )}
          {!isClient && <ResponsibleBadge name={lead.responsible_name} className="mt-1" />}
        </button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" className="-mr-2 -mt-2 shrink-0" aria-label={`Opções de ${lead.name}`}>
              <MoreVertical className="h-4 w-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={onEdit}>
              <Pencil className="h-4 w-4 mr-2" />
              Editar
            </DropdownMenuItem>
            {!isClient && (
              <DropdownMenuItem onClick={onDelete} className="text-destructive">
                <Trash2 className="h-4 w-4 mr-2" />
                Excluir
              </DropdownMenuItem>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {((lead.recurringValue || 0) > 0 || (lead.specificValue || 0) > 0) && (
        <p className="mt-1 text-sm font-semibold">
          {(lead.recurringValue || 0) > 0 && <span className="block">{formatCurrencyBRL(lead.recurringValue || 0)}/mês</span>}
          {(lead.specificValue || 0) > 0 && <span className="block">{formatCurrencyBRL(lead.specificValue || 0)} pontual</span>}
        </p>
      )}

      {lead.services && lead.services.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {lead.services.map((service) => {
            const svc = lead.clientServices?.find((s) => s.name === service)
            const kind = svc?.kind
            const svcValue = svc?.value ?? 0
            return (
              <span key={service} className="rounded-md bg-secondary px-2 py-0.5 text-xs font-medium text-muted-foreground">
                {service}
                {svcValue ? ` · ${formatCurrencyBRL(svcValue)}${kind === 'recorrente' ? '/mês' : ''}` : kind === 'especifico' ? ' · pontual' : ''}
              </span>
            )
          })}
        </div>
      )}

      {(digits || lead.email || lead.source) && (
        <div className="-mb-1 mt-2 flex min-h-9 items-center gap-1 border-t pt-1">
          {digits && (
            <a
              href={`https://wa.me/${digits}`}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`WhatsApp de ${lead.name}`}
              className="-ml-2 flex h-10 w-10 items-center justify-center text-muted-foreground hover:text-foreground"
            >
              <MessageCircle className="h-4 w-4" />
            </a>
          )}
          {lead.email && (
            <a
              href={`mailto:${lead.email}`}
              aria-label={`E-mail de ${lead.name}`}
              className="flex h-10 w-10 items-center justify-center text-muted-foreground hover:text-foreground"
            >
              <Mail className="h-4 w-4" />
            </a>
          )}
          {lead.source && <span className="ml-auto truncate text-xs text-muted-foreground">{lead.source}</span>}
        </div>
      )}
    </div>
  )
}

// ─── Main CRM Kanban ──────────────────────────────────────────────────────────
interface CRMKanbanProps {
  initialCards?: CRMCard[]
}

export function CRMKanban({ initialCards = [] }: CRMKanbanProps) {
  const [leads, setLeads] = useState<CRMCard[]>(Array.isArray(initialCards) ? initialCards : [])
  const [isLoading, setIsLoading] = useState(false)
  const [, startTransition] = useTransition()
  const [searchQuery, setSearchQuery] = useState('')
  const [searchOpen, setSearchOpen] = useState(false)
  const [serviceFilter, setServiceFilter] = useState<string>('all')
  
  // Drag state
  const [draggedItem, setDraggedItem] = useState<CRMCard | null>(null)
  const [dragOverId, setDragOverId] = useState<string | null>(null)
  const { onDragStart: dragScrollStart, onDragEnd: dragScrollEnd } = useDragScroll()
  
  // Detail modal
  const [selectedLead, setSelectedLead] = useState<CRMCard | null>(null)
  const [detailOpen, setDetailOpen] = useState(false)
  
  // Edit modal
  const [editingLead, setEditingLead] = useState<CRMCard | null>(null)
  const [editingClient, setEditingClient] = useState<Client | null>(null)
  
  // Delete dialog
  const [deletingLead, setDeletingLead] = useState<CRMCard | null>(null)

  async function loadLeads() {
    try {
      const data = await getCRMCards()
      // Ensure data is always an array
      setLeads(Array.isArray(data) ? data : [])
    } catch (error) {
      console.error('[v0] Error loading CRM cards:', error)
      setLeads([])
    } finally {
      setIsLoading(false)
    }
  }

  const filteredLeads = useMemo(() => {
    let result = leads

    if (serviceFilter !== 'all') {
      result = result.filter((lead) => lead.services?.includes(serviceFilter))
    }

    if (searchQuery) {
      const query = searchQuery.toLowerCase()
      result = result.filter(
        (lead) =>
          lead.name.toLowerCase().includes(query) ||
          lead.company?.toLowerCase().includes(query) ||
          lead.email?.toLowerCase().includes(query) ||
          lead.source?.toLowerCase().includes(query)
      )
    }

    return result
  }, [leads, searchQuery, serviceFilter])

  const getColumnLeads = (status: CRMStatus) =>
    filteredLeads.filter((lead) => lead.status === status)

  // Drag handlers
  const handleDragStart = (e: React.DragEvent, lead: CRMCard) => {
    setDraggedItem(lead)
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

  const moveCard = (card: CRMCard, newStatus: CRMStatus, withUndo = true) => {
    const oldStatus = card.status
    if (oldStatus === newStatus) return

    // Clientes só podem ser movidos entre as colunas de contrato
    if (card.entity === 'client' && !CRM_TO_CONTRACT_STATUS[newStatus]) {
      toast.error('Clientes só podem ser movidos entre Contrato Ativo, Pausado e Cancelado.')
      return
    }

    // Optimistic update
    setLeads((prev) => prev.map((lead) => (lead.id === card.id ? { ...lead, status: newStatus } : lead)))

    startTransition(async () => {
      try {
        await updateCRMCardStatus(card.id, card.entity, newStatus)
        if (card.entity === 'lead' && newStatus === 'contrato_ativo') {
          toast.success('Contrato fechado: o cliente foi criado e já aparece na aba Clientes.')
          loadLeads()
          return
        }
        toast.success(
          `${card.name} foi para ${CRM_STATUS_CONFIG[newStatus].label}`,
          withUndo
            ? { action: { label: 'Desfazer', onClick: () => moveCard({ ...card, status: newStatus }, oldStatus, false) } }
            : undefined,
        )
      } catch {
        // Rollback on error
        toast.error('Não consegui mudar a etapa. Tente de novo.')
        loadLeads()
      }
    })
  }

  const handleDrop = (e: React.DragEvent, newStatus: CRMStatus) => {
    e.preventDefault()
    if (draggedItem) moveCard(draggedItem, newStatus)
    setDraggedItem(null)
    setDragOverId(null)
  }

  // Actions
  const openDetail = (lead: CRMCard) => {
    setSelectedLead(lead)
    setDetailOpen(true)
  }

  const handleEdit = async (lead: CRMCard) => {
    setDetailOpen(false)
    if (lead.entity === 'client') {
      const full = await getClientById(lead.id)
      if (full) setEditingClient(full)
      return
    }
    setEditingLead(lead)
  }

  const handleDeleteConfirm = async () => {
    if (!deletingLead) return
    try {
      await deleteCRMLead(deletingLead.id)
      setLeads((prev) => prev.filter((l) => l.id !== deletingLead.id))
      setDeletingLead(null)
      setDetailOpen(false)
    } catch (error) {
      console.error('[v0] Error deleting lead:', error)
    }
  }

  // Abre na primeira etapa que tem alguém, em vez de numa coluna vazia
  const { boardRef, active, goTo, onScroll } = useSnapBoard()
  const positioned = useRef(false)
  useEffect(() => {
    if (positioned.current || leads.length === 0) return
    positioned.current = true
    const first = CRM_COLUMNS.findIndex((column) => leads.some((lead) => lead.status === column.id))
    if (first > 0 && window.innerWidth < 640) goTo(first, false)
  }, [leads, goTo])

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    )
  }

  return (
    <>
      {/* Detail Modal */}
      <LeadDetailModal
        lead={selectedLead}
        open={detailOpen}
        onClose={() => setDetailOpen(false)}
        onEdit={() => selectedLead && handleEdit(selectedLead)}
        onDelete={() => {
          if (selectedLead) setDeletingLead(selectedLead)
        }}
        onMove={(status) => {
          setDetailOpen(false)
          if (selectedLead) moveCard(selectedLead, status)
        }}
      />

      {/* Edit Modal - controlled externally */}
      <CRMLeadFormDialogControlled
        lead={editingLead}
        open={!!editingLead}
        onOpenChange={(open) => !open && setEditingLead(null)}
        onSuccess={() => {
          loadLeads()
          setEditingLead(null)
        }}
      />

      {/* Edição de cliente (mesmo formulário da aba Clientes) */}
      <ClientFormDialog
        client={editingClient}
        open={!!editingClient}
        onOpenChange={(o) => !o && setEditingClient(null)}
        onSuccess={() => {
          loadLeads()
          setEditingClient(null)
        }}
      />

      {/* Delete Dialog */}
      <DeleteDialog
        open={!!deletingLead}
        onOpenChange={(open) => !open && setDeletingLead(null)}
        onConfirm={handleDeleteConfirm}
        title="Excluir Lead"
        description={`Tem certeza que deseja excluir "${deletingLead?.name}"? Esta ação não pode ser desfeita.`}
      />

      {/* Filters: tudo em uma linha */}
      <div className="flex items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="icon"
          className={cn('shrink-0 bg-secondary border-border', searchQuery && !searchOpen && 'border-primary text-primary')}
          aria-label={searchOpen ? 'Fechar busca' : 'Buscar'}
          onClick={() => {
            if (searchOpen) setSearchQuery('')
            setSearchOpen((v) => !v)
          }}
        >
          {searchOpen ? <X className="h-4 w-4" /> : <Search className="h-4 w-4" />}
        </Button>
        {searchOpen ? (
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              autoFocus
              type="search"
              placeholder="Buscar..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-9 bg-secondary border-border"
            />
          </div>
        ) : (
          <div className="min-w-0 flex-1">
            <FilterPill
              label="Filtrar por serviço"
              value={serviceFilter}
              onChange={setServiceFilter}
              options={[
                { value: 'all', label: 'Todos os serviços' },
                ...CRM_SERVICES.map((service) => ({ value: service, label: service })),
              ]}
            />
          </div>
        )}
        <CRMLeadFormDialog
          onSuccess={loadLeads}
          trigger={
            <Button type="button" size="icon" className="shrink-0 bg-primary text-primary-foreground" aria-label="Adicionar lead">
              <Plus className="h-5 w-5" />
            </Button>
          }
        />
      </div>

      <BoardChips
        items={CRM_COLUMNS.map((column) => ({ id: column.id, label: column.title, count: getColumnLeads(column.id).length }))}
        active={active}
        onSelect={goTo}
      />

      {/* Kanban Board */}
      <div ref={boardRef} onScroll={onScroll} className={BOARD_CLASS}>
          {CRM_COLUMNS.map((column) => {
            const columnLeads = getColumnLeads(column.id)
            const columnTotal = columnLeads.reduce((sum, lead) => sum + (lead.value || 0), 0)
            const recurringTotal = columnLeads.reduce((sum, lead) => sum + (lead.recurringValue || 0), 0)
            const specificTotal = columnLeads.reduce((sum, lead) => sum + (lead.specificValue || 0), 0)

            return (
              <div
                key={column.id}
                className={COLUMN_CLASS}
                onDragOver={handleDragOver}
                onDrop={(e) => handleDrop(e, column.id)}
              >
                {/* Column Header */}
                <div className="mb-2 flex items-start justify-between gap-2 px-1">
                  <div className="min-w-0">
                    <h2 className="text-[15px] font-bold">
                      {column.title} <span className="font-medium text-muted-foreground">{columnLeads.length}</span>
                    </h2>
                    {columnTotal > 0 && (
                      <p className="text-sm font-semibold">{formatCurrencyBRL(columnTotal)}</p>
                    )}
                    {(recurringTotal > 0 || specificTotal > 0) && (
                      <p className="text-xs text-muted-foreground">
                        {formatCurrencyBRL(recurringTotal)}/mês · pontual {formatCurrencyBRL(specificTotal)}
                      </p>
                    )}
                  </div>
                  <CRMLeadFormDialog
                    defaultStatus={column.id}
                    onSuccess={loadLeads}
                    trigger={
                      <Button variant="ghost" size="icon" className="-mr-1 -mt-1 shrink-0" aria-label={`Novo lead em ${column.title}`}>
                        <Plus className="h-4 w-4" />
                      </Button>
                    }
                  />
                </div>

                {/* Column Content */}
                <div className="min-h-[160px] space-y-2">
                  {columnLeads.length === 0 ? (
                    <p className="text-xs text-muted-foreground text-center py-8">
                      Nenhum lead
                    </p>
                  ) : (
                    columnLeads.map((lead) => (
                      <LeadCard
                        key={lead.id}
                        lead={lead}
                        onDragStart={(e) => handleDragStart(e, lead)}
                        onDragEnd={handleDragEnd}
                        onDragOver={(e) => handleCardDragOver(e, lead.id)}
                        isDragging={draggedItem?.id === lead.id}
                        isDragOver={dragOverId === lead.id}
                        onClick={() => openDetail(lead)}
                        onEdit={() => handleEdit(lead)}
                        onDelete={() => setDeletingLead(lead)}
                      />
                    ))
                  )}
                </div>
              </div>
            )
          })}
      </div>
    </>
  )
}
