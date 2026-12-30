'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import {
  addMonths, addWeeks, eachDayOfInterval, endOfMonth, endOfWeek, format,
  isBefore, startOfDay, startOfMonth, startOfWeek,
} from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { ChevronLeft, ChevronRight, ExternalLink, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import {
  deleteCalendarEvent, getCalendarItems, moveCalendarEvent, saveCalendarEvent,
  type CalendarEventInput, type CalendarItem,
} from '@/lib/data/calendar'
import { getClients } from '@/lib/data/clients'
import { getUsers } from '@/lib/data/users'
import { useCreateParam } from '@/lib/hooks/use-create-param'
import { CalendarGrid } from './calendar-grid'
import { EventDialog } from './event-dialog'
import { EVENT_STATUS, EVENT_TYPES, SOURCE_LABEL } from './calendar-meta'
import type { CalendarEventType } from '@/lib/data/calendar'

const ALL = '__all__'

export function CalendarContent() {
  // O app não tem um Toaster global, então avisos ficam num banner da própria tela
  const [notice, setNotice] = useState<{ kind: 'error' | 'ok'; text: string } | null>(null)
  const toast = {
    error: (text: string) => setNotice({ kind: 'error', text }),
    success: (text: string) => { setNotice({ kind: 'ok', text }); setTimeout(() => setNotice(null), 2500) },
  }
  const [view, setView] = useState<'month' | 'week'>('month')
  const [cursor, setCursor] = useState(new Date())
  const [typeFilter, setTypeFilter] = useState(ALL)
  const [clientFilter, setClientFilter] = useState(ALL)
  const [items, setItems] = useState<CalendarItem[]>([])
  const [loading, setLoading] = useState(true)
  const [clients, setClients] = useState<{ id: string; name: string }[]>([])
  const [users, setUsers] = useState<{ id: string; name: string }[]>([])
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editing, setEditing] = useState<CalendarItem | null>(null)
  const [defaultDate, setDefaultDate] = useState(new Date())
  const [detail, setDetail] = useState<CalendarItem | null>(null)

  const { days, rangeStart, rangeEnd } = useMemo(() => {
    const s = view === 'month' ? startOfWeek(startOfMonth(cursor)) : startOfWeek(cursor)
    const e = view === 'month' ? endOfWeek(endOfMonth(cursor)) : endOfWeek(cursor)
    return { days: eachDayOfInterval({ start: s, end: e }), rangeStart: s, rangeEnd: new Date(e.getTime() + 1) }
  }, [view, cursor])

  const load = useCallback(async () => {
    setLoading(true)
    try {
      setItems(await getCalendarItems(rangeStart.toISOString(), rangeEnd.toISOString()))
      setNotice((n) => (n?.kind === 'error' ? null : n))
    } catch (e: any) {
      toast.error(`Erro ao carregar o calendário: ${e?.message || 'verifique a tabela calendar_events'}`)
    }
    setLoading(false)
  }, [rangeStart, rangeEnd])

  useEffect(() => { load() }, [load])

  useEffect(() => {
    getClients().then((c) => setClients(c.map((x) => ({ id: x.id, name: x.name })))).catch(() => {})
    getUsers({ status: 'Ativo' }).then((u) => setUsers(u.map((x) => ({ id: x.id, name: x.name })))).catch(() => {})
  }, [])

  const filtered = items.filter((i) =>
    (typeFilter === ALL || i.type === typeFilter) &&
    (clientFilter === ALL || i.client_id === clientFilter))

  const today = startOfDay(new Date())
  const overdue = items.filter((i) => i.status !== 'concluido' && isBefore(new Date(i.date), today)).length

  const openNew = (d: Date) => { setEditing(null); setDefaultDate(d); setDialogOpen(true) }
  useCreateParam(() => openNew(new Date()))

  const onItemClick = (i: CalendarItem) => {
    if (i.source === 'manual') { setEditing(i); setDialogOpen(true) } else setDetail(i)
  }

  const onSave = async (input: CalendarEventInput) => {
    const r = await saveCalendarEvent(input)
    if (!r.ok) { toast.error(r.error || 'Erro ao salvar'); return false }
    toast.success('Salvo')
    await load()
    return true
  }

  const onDelete = async (id: string) => {
    const r = await deleteCalendarEvent(id)
    if (!r.ok) toast.error(r.error || 'Erro ao excluir')
    await load()
  }

  const onMove = async (id: string, startsAt: string) => {
    setItems((prev) => prev.map((i) => (i.id === id ? { ...i, date: startsAt } : i)))
    const r = await moveCalendarEvent(id, startsAt)
    if (!r.ok) { toast.error(r.error || 'Erro ao mover'); load() }
  }

  const step = (dir: 1 | -1) => setCursor((c) => (view === 'month' ? addMonths(c, dir) : addWeeks(c, dir)))
  const rawTitle = view === 'month'
    ? format(cursor, "MMMM 'de' yyyy", { locale: ptBR })
    : `${format(days[0], 'd MMM', { locale: ptBR })} – ${format(days[6], 'd MMM yyyy', { locale: ptBR })}`
  const title = rawTitle.charAt(0).toUpperCase() + rawTitle.slice(1)

  return (
    <div className="flex flex-col gap-4 p-3 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Calendário</h1>
          <p className="text-sm text-muted-foreground">
            Demandas, publicações, cobranças, reuniões e prazos num lugar só
            {overdue > 0 && <span className="font-medium text-destructive"> · {overdue} atrasado(s)</span>}
          </p>
        </div>
        <Button onClick={() => openNew(new Date())}><Plus className="mr-2 h-4 w-4" />Novo item</Button>
      </div>

      {notice && (
        <div role="alert" className={`rounded-lg border px-3 py-2 text-sm ${notice.kind === 'error'
          ? 'border-destructive/40 bg-destructive/10 text-destructive'
          : 'border-primary/40 bg-primary/10 text-primary'}`}>
          {notice.text}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <Button variant="outline" size="icon" aria-label="Anterior" onClick={() => step(-1)}><ChevronLeft className="h-4 w-4" /></Button>
        <Button variant="outline" size="icon" aria-label="Próximo" onClick={() => step(1)}><ChevronRight className="h-4 w-4" /></Button>
        <Button variant="outline" onClick={() => setCursor(new Date())}>Hoje</Button>
        <h2 className="mx-2 text-lg font-semibold">{title}</h2>
        <div className="flex-1" />
        <Tabs value={view} onValueChange={(v) => setView(v as 'month' | 'week')}>
          <TabsList>
            <TabsTrigger value="month">Mês</TabsTrigger>
            <TabsTrigger value="week">Semana</TabsTrigger>
          </TabsList>
        </Tabs>
        <Select value={typeFilter} onValueChange={setTypeFilter}>
          <SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>Todos os tipos</SelectItem>
            {Object.entries(EVENT_TYPES).map(([k, v]) => <SelectItem key={k} value={k}>{v.label}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={clientFilter} onValueChange={setClientFilter}>
          <SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>Todos os clientes</SelectItem>
            {clients.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>

      <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
        {(Object.keys(EVENT_TYPES) as CalendarEventType[]).map((k) => (
          <span key={k} className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: EVENT_TYPES[k].color }} />
            {EVENT_TYPES[k].label}
          </span>
        ))}
      </div>

      <div className={loading ? 'opacity-60 transition-opacity' : 'transition-opacity'}>
        <CalendarGrid
          days={days} month={cursor} items={filtered}
          tall={view === 'week'} maxPerDay={view === 'week' ? 20 : 3}
          onDayClick={openNew} onItemClick={onItemClick} onMove={onMove}
        />
      </div>

      <EventDialog
        open={dialogOpen} onOpenChange={setDialogOpen}
        item={editing} defaultDate={defaultDate}
        clients={clients} users={users} onSave={onSave} onDelete={onDelete}
      />

      <Dialog open={!!detail} onOpenChange={(o) => !o && setDetail(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>{detail?.title}</DialogTitle></DialogHeader>
          {detail && (
            <div className="space-y-2 text-sm">
              <p><span className="text-muted-foreground">Tipo:</span> {EVENT_TYPES[detail.type].label}</p>
              <p><span className="text-muted-foreground">Data:</span> {format(new Date(detail.date), "dd/MM/yyyy", { locale: ptBR })}</p>
              {detail.client_name && <p><span className="text-muted-foreground">Cliente:</span> {detail.client_name}</p>}
              {detail.responsible_name && <p><span className="text-muted-foreground">Responsável:</span> {detail.responsible_name}</p>}
              <p><span className="text-muted-foreground">Status:</span> {EVENT_STATUS[detail.status]}</p>
              {detail.description && <p className="text-muted-foreground">{detail.description}</p>}
              {detail.href && (
                <Button asChild className="mt-2">
                  <Link href={detail.href}><ExternalLink className="mr-2 h-4 w-4" />Abrir em {SOURCE_LABEL[detail.source]}</Link>
                </Button>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
