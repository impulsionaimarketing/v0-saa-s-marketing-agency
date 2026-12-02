'use client'

import { useEffect, useState } from 'react'
import { format } from 'date-fns'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import type { CalendarEventInput, CalendarEventStatus, CalendarEventType, CalendarItem } from '@/lib/data/calendar'
import { EVENT_STATUS, EVENT_TYPES } from './calendar-meta'

interface Option { id: string; name: string }

interface Props {
  open: boolean
  onOpenChange: (o: boolean) => void
  // item existente (editar) ou só a data sugerida (novo)
  item: CalendarItem | null
  defaultDate: Date
  clients: Option[]
  users: Option[]
  onSave: (e: CalendarEventInput) => Promise<boolean>
  onDelete: (id: string) => void
}

const NONE = '__none__'

export function EventDialog({ open, onOpenChange, item, defaultDate, clients, users, onSave, onDelete }: Props) {
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [type, setType] = useState<CalendarEventType>('compromisso')
  const [status, setStatus] = useState<CalendarEventStatus>('pendente')
  const [date, setDate] = useState('')
  const [time, setTime] = useState('09:00')
  const [allDay, setAllDay] = useState(false)
  const [clientId, setClientId] = useState(NONE)
  const [responsibleId, setResponsibleId] = useState(NONE)
  const [link, setLink] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open) return
    const d = item ? new Date(item.date) : defaultDate
    setTitle(item?.title || '')
    setDescription(item?.description || '')
    setType(item?.type || 'compromisso')
    setStatus(item?.status || 'pendente')
    setDate(format(d, 'yyyy-MM-dd'))
    setTime(item ? format(d, 'HH:mm') : '09:00')
    setAllDay(item?.all_day ?? false)
    setClientId(item?.client_id || NONE)
    setResponsibleId(item?.responsible_id || NONE)
    setLink(item?.link || '')
  }, [open, item, defaultDate])

  const submit = async () => {
    if (!title.trim() || !date) return
    setSaving(true)
    const ok = await onSave({
      id: item?.id,
      title: title.trim(),
      description: description.trim() || null,
      type, status,
      starts_at: new Date(`${date}T${allDay ? '12:00' : time}`).toISOString(),
      all_day: allDay,
      client_id: clientId === NONE ? null : clientId,
      responsible_id: responsibleId === NONE ? null : responsibleId,
      link: link.trim() || null,
    })
    setSaving(false)
    if (ok) onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{item ? 'Editar item' : 'Novo item'}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label>Título</Label>
            <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Ex: Reunião de alinhamento" autoFocus />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Tipo</Label>
              <Select value={type} onValueChange={(v) => setType(v as CalendarEventType)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {Object.entries(EVENT_TYPES).map(([k, v]) => (
                    <SelectItem key={k} value={k}>
                      <span className="inline-flex items-center gap-2">
                        <span className="h-2.5 w-2.5 rounded-full" style={{ background: v.color }} />{v.label}
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Status</Label>
              <Select value={status} onValueChange={(v) => setStatus(v as CalendarEventStatus)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {Object.entries(EVENT_STATUS).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Data</Label>
              <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>Hora</Label>
              <Input type="time" value={time} disabled={allDay} onChange={(e) => setTime(e.target.value)} />
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Switch checked={allDay} onCheckedChange={setAllDay} id="cal-allday" />
            <Label htmlFor="cal-allday">Dia inteiro</Label>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Cliente</Label>
              <Select value={clientId} onValueChange={setClientId}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>Interno (sem cliente)</SelectItem>
                  {clients.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Responsável</Label>
              <Select value={responsibleId} onValueChange={setResponsibleId}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>Ninguém</SelectItem>
                  {users.map((u) => <SelectItem key={u.id} value={u.id}>{u.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="space-y-1.5">
            <Label>Link (Drive, post, reunião)</Label>
            <Input value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://" />
          </div>
          <div className="space-y-1.5">
            <Label>Observações</Label>
            <Textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={3} />
          </div>
        </div>
        <DialogFooter className="gap-2 sm:justify-between">
          {item ? (
            <Button variant="ghost" className="text-destructive" onClick={() => { onDelete(item.id); onOpenChange(false) }}>
              Excluir
            </Button>
          ) : <span />}
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
            <Button onClick={submit} disabled={!title.trim() || !date || saving}>Salvar</Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
