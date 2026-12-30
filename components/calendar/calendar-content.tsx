'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import {
  addMonths, addWeeks, eachDayOfInterval, endOfMonth, endOfWeek, format,
  isBefore, isSameDay, isSameMonth, startOfDay, startOfMonth, startOfWeek,
} from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { ChevronLeft, ChevronRight, ExternalLink, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { FilterPill, PillRow, SectionTitle, Segmented } from '@/components/shared/screen-kit'
import { MonthAgenda, dayTitle } from '@/components/shared/month-agenda'
import { useModuleAccess } from '@/lib/hooks/use-module-access'
import { cn } from '@/lib/utils'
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
import { EVENT_BAR, EVENT_STATUS, EVENT_TYPES, SOURCE_LABEL } from './calendar-meta'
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
  const [allItems, setItems] = useState<CalendarItem[]>([])
  // Cobranças trazem o valor de cada cliente: só para quem tem acesso a elas
  const payments = useModuleAccess('cobrancas')
  const seesPayments = payments.canView && !payments.isBlocked
  const items = seesPayments ? allItems : allItems.filter((i) => i.source !== 'cobranca')
  const [loading, setLoading] = useState(true)
  const [clients, setClients] = useState<{ id: string; name: string }[]>([])
  const [users, setUsers] = useState<{ id: string; name: string }[]>([])
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editing, setEditing] = useState<CalendarItem | null>(null)
  const [defaultDate, setDefaultDate] = useState(new Date())
  const [selectedDay, setSelectedDay] = useState(new Date())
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

  const goToDate = (date: Date) => {
    setCursor(date)
    // Mantém um dia do mês aberto selecionado na versão de celular
    if (view === 'month') setSelectedDay(isSameMonth(date, new Date()) ? new Date() : startOfMonth(date))
  }
  const step = (dir: 1 | -1) => goToDate(view === 'month' ? addMonths(cursor, dir) : addWeeks(cursor, dir))
  const itemsOf = (day: Date) => filtered.filter((i) => isSameDay(new Date(i.date), day))

  const renderDay = (day: Date) => {
    const list = itemsOf(day)
    if (list.length === 0) return <p className="py-3 text-sm text-muted-foreground">Dia livre.</p>
    return (
      <ul className="divide-y divide-border">
        {list.map((i) => (
          <li key={i.id}>
            <button type="button" onClick={() => onItemClick(i)} className="flex min-h-16 w-full items-center gap-3 py-2 text-left">
              <span className={cn('h-10 w-1 shrink-0 rounded-full', EVENT_BAR[i.type])} />
              <span className={cn('min-w-0 flex-1', i.status === 'concluido' && 'text-muted-foreground')}>
                <span className={cn('line-clamp-2 font-semibold leading-snug', i.status === 'concluido' && 'line-through')}>{i.title}</span>
                <span className="block truncate text-sm text-muted-foreground">
                  {EVENT_TYPES[i.type].label}{i.client_name ? `, ${i.client_name}` : ''}
                </span>
              </span>
              {!i.all_day && <span className="shrink-0 text-sm font-semibold">{format(new Date(i.date), 'HH:mm')}</span>}
            </button>
          </li>
        ))}
      </ul>
    )
  }

  const rawTitle = view === 'month'
    ? format(cursor, "MMMM 'de' yyyy", { locale: ptBR })
    : `${format(days[0], 'd MMM', { locale: ptBR })} – ${format(days[6], 'd MMM yyyy', { locale: ptBR })}`
  const title = rawTitle.charAt(0).toUpperCase() + rawTitle.slice(1)

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Calendário</h1>
          <p className="text-sm text-muted-foreground">
            <span className="hidden sm:inline">Demandas, publicações, cobranças, reuniões e prazos num lugar só</span>
            {overdue > 0 && (
              <span className="font-medium text-destructive">
                <span className="hidden sm:inline"> · </span>{overdue} {overdue === 1 ? 'atrasado' : 'atrasados'}
              </span>
            )}
          </p>
        </div>
        <Button className="shrink-0" onClick={() => openNew(new Date())}><Plus className="h-4 w-4" />Novo item</Button>
      </div>

      {notice && (
        <div role="alert" className={`rounded-lg border px-3 py-2 text-sm ${notice.kind === 'error'
          ? 'border-destructive/40 bg-destructive/10 text-destructive'
          : 'border-primary/40 bg-primary/10 text-primary'}`}>
          {notice.text}
        </div>
      )}

      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="icon" className="-ml-2 sm:ml-0" aria-label="Anterior" onClick={() => step(-1)}><ChevronLeft className="h-5 w-5" /></Button>
          <h2 className="flex-1 text-center text-lg font-bold sm:flex-none sm:px-2">{title}</h2>
          <Button variant="ghost" size="icon" aria-label="Próximo" onClick={() => step(1)}><ChevronRight className="h-5 w-5" /></Button>
          <Button variant="outline" onClick={() => goToDate(new Date())}>Hoje</Button>
        </div>
        <Segmented
          label="Visão"
          className="sm:ml-auto"
          value={view}
          onChange={setView}
          options={[
            { value: 'month', label: 'Mês' },
            { value: 'week', label: 'Semana' },
          ]}
        />
        <PillRow>
          <FilterPill
            label="Tipo"
            value={typeFilter}
            onChange={setTypeFilter}
            allValue={ALL}
            options={[{ value: ALL, label: 'Todos os tipos' }, ...Object.entries(EVENT_TYPES).map(([k, v]) => ({ value: k, label: v.label }))]}
          />
          <FilterPill
            label="Cliente"
            value={clientFilter}
            onChange={setClientFilter}
            allValue={ALL}
            options={[{ value: ALL, label: 'Todos os clientes' }, ...clients.map((c) => ({ value: c.id, label: c.name }))]}
          />
        </PillRow>
      </div>

      <div className="hidden flex-wrap gap-3 text-xs text-muted-foreground sm:flex">
        {(Object.keys(EVENT_TYPES) as CalendarEventType[]).map((k) => (
          <span key={k} className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: EVENT_TYPES[k].color }} />
            {EVENT_TYPES[k].label}
          </span>
        ))}
      </div>

      {/* Celular: mês com pontos e lista do dia, ou a semana em lista */}
      <div className={cn('transition-opacity sm:hidden', loading && 'opacity-60')}>
        {view === 'month' ? (
          <MonthAgenda days={days} month={cursor} selected={selectedDay} onSelect={setSelectedDay} countFor={(day) => itemsOf(day).length}>
            {renderDay(selectedDay)}
            <Button variant="secondary" className="mt-2 w-full" onClick={() => openNew(selectedDay)}>
              <Plus className="h-4 w-4" />Adicionar neste dia
            </Button>
          </MonthAgenda>
        ) : (
          <div className="space-y-5">
            {days.map((day) => (
              <section key={day.toISOString()}>
                <SectionTitle aside={itemsOf(day).length || undefined}>{dayTitle(day)}</SectionTitle>
                {renderDay(day)}
              </section>
            ))}
          </div>
        )}
      </div>

      <div className={cn('hidden transition-opacity sm:block', loading && 'opacity-60')}>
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
