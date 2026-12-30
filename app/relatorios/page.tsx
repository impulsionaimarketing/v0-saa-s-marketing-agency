'use client'

import { useEffect, useMemo, useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { FileText, Plus, Loader2, ChevronRight, Send, Check, X, Trash2 } from 'lucide-react'
import { ProtectedRoute } from '@/components/auth/protected-route'
import { ModuleAccessWrapper } from '@/components/auth/module-access-wrapper'
import { AppShell } from '@/components/layout/app-shell'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Checkbox } from '@/components/ui/checkbox'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { getClients, type Client } from '@/lib/data/clients'
import { getClientReports, createClientReport, deleteClientReports, type ClientReport } from '@/lib/data/client-reports'
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { sendReportsToWhatsApp, type SendResult } from '@/lib/reports/send'
import { mergeGroups } from '@/lib/reports/visibility'
import { cn } from '@/lib/utils'

const STATUS_LABEL = { rascunho: 'Rascunho', enviado: 'Enviado', visualizado: 'Visualizado' } as const
const STATUS_STYLE = {
  rascunho: 'bg-muted text-muted-foreground border-muted',
  enviado: 'bg-warning/10 text-warning border-warning/20',
  visualizado: 'bg-success/10 text-success border-success/20',
} as const

const DEFAULT_MESSAGE =
  'Olá! Segue o relatório semanal da *{cliente}* ({periodo}):\n{link}\n\nQualquer dúvida é só chamar! 🚀'

const iso = (d: Date) => d.toISOString().slice(0, 10)
const fmtBR = (v: string) => v.split('-').reverse().join('/')

type Preset = 'semana' | 'anterior' | 'este' | 'custom'

function presetRange(preset: Preset): { start: string; end: string } {
  const now = new Date()
  if (preset === 'semana') {
    // Última semana fechada: segunda a domingo
    const dow = (now.getDay() + 6) % 7
    const monday = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate() - dow - 7))
    return { start: iso(monday), end: iso(new Date(monday.getTime() + 6 * 86400000)) }
  }
  if (preset === 'anterior') {
    return { start: iso(new Date(Date.UTC(now.getFullYear(), now.getMonth() - 1, 1))), end: iso(new Date(Date.UTC(now.getFullYear(), now.getMonth(), 0))) }
  }
  // Este mês: do dia 1 até ontem (hoje ainda não fechou)
  const yesterday = new Date(now.getTime() - 86400000)
  const first = new Date(Date.UTC(now.getFullYear(), now.getMonth(), 1))
  return { start: iso(first), end: iso(yesterday < first ? now : yesterday) }
}

export default function RelatoriosPage() {
  const router = useRouter()
  const [reports, setReports] = useState<ClientReport[]>([])
  const [clients, setClients] = useState<Client[]>([])
  const [loading, setLoading] = useState(true)
  const [clientFilter, setClientFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')

  const [open, setOpen] = useState(false)
  const [clientId, setClientId] = useState('')
  const [preset, setPreset] = useState<Preset>('semana')
  const [range, setRange] = useState(() => presetRange('semana'))
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  // Seleção para envio ao cliente
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [delOpen, setDelOpen] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [delError, setDelError] = useState<string | null>(null)
  const [sendOpen, setSendOpen] = useState(false)
  const [message, setMessage] = useState(DEFAULT_MESSAGE)
  const [sending, setSending] = useState(false)
  const [sendError, setSendError] = useState<string | null>(null)
  const [sendResults, setSendResults] = useState<SendResult[] | null>(null)
  const [sendHidden, setSendHidden] = useState<Set<string>>(new Set())

  const load = async () => {
    const [r, c] = await Promise.all([getClientReports(), getClients({ status: 'Ativo' })])
    setReports(r)
    setClients(c)
    setLoading(false)
  }
  useEffect(() => {
    load()
  }, [])

  const filtered = useMemo(
    () =>
      reports.filter(
        (r) => (clientFilter === 'all' || r.client_id === clientFilter) && (statusFilter === 'all' || r.status === statusFilter),
      ),
    [reports, clientFilter, statusFilter],
  )

  // Qualquer relatório pode ser marcado (para apagar); só rascunho com grupo de WhatsApp pode ser enviado
  const canSend = (r: ClientReport) => r.status === 'rascunho' && !!r.whatsapp_group_name
  const selectedReports = reports.filter((r) => selected.has(r.id))
  const sendable = selectedReports.filter(canSend)
  const alreadySent = selectedReports.filter((r) => r.status !== 'rascunho').length
  const allSelected = filtered.length > 0 && filtered.every((r) => selected.has(r.id))

  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  const toggleAll = () => setSelected(allSelected ? new Set() : new Set(filtered.map((r) => r.id)))

  const confirmDelete = async () => {
    setDelError(null)
    setDeleting(true)
    try {
      await deleteClientReports(Array.from(selected))
      setDelOpen(false)
      setSelected(new Set())
      await load()
    } catch (e) {
      setDelError(e instanceof Error ? e.message : 'Não consegui apagar')
    } finally {
      setDeleting(false)
    }
  }

  const sendGroups = mergeGroups(sendable.map((r) => r.snapshot))
  const sendKeys = sendGroups.flatMap((g) => g.items.map((i) => i.key))
  const toggleSendKey = (key: string) =>
    setSendHidden((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })

  const openSend = () => {
    setSendError(null)
    setSendResults(null)
    // Começa com o que já estava escondido no primeiro relatório marcado
    setSendHidden(new Set(sendable[0]?.snapshot.hidden || []))
    setSendOpen(true)
  }
  const closeSend = (value: boolean) => {
    setSendOpen(value)
    if (!value && sendResults) {
      // Tira da seleção o que foi enviado; o que falhou continua marcado para tentar de novo
      const failed = new Set(sendResults.filter((x) => !x.ok).map((x) => x.report_id))
      setSelected(failed)
      load()
    }
  }
  const confirmSend = async () => {
    setSendError(null)
    setSending(true)
    try {
      setSendResults(await sendReportsToWhatsApp(sendable.map((r) => r.id), message, Array.from(sendHidden)))
    } catch (e) {
      setSendError(e instanceof Error ? e.message : 'Erro ao enviar')
    } finally {
      setSending(false)
    }
  }

  const choosePreset = (p: Preset) => {
    setPreset(p)
    if (p !== 'custom') setRange(presetRange(p))
  }

  const handleCreate = () => {
    setError(null)
    if (!clientId) return setError('Escolha o cliente.')
    if (range.end < range.start) return setError('A data final não pode ser antes da inicial.')
    startTransition(async () => {
      try {
        const created = await createClientReport({ clientId, start: range.start, end: range.end })
        setOpen(false)
        router.push(`/relatorios/${created.id}`)
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Erro ao gerar o relatório')
      }
    })
  }

  return (
    <ProtectedRoute>
      <ModuleAccessWrapper moduleName="relatorios" moduleDisplayName="Relatórios">
        <AppShell>
          <div className={cn('space-y-4', selected.size > 0 && 'pb-20')}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <h1 className="text-2xl font-bold">Relatórios</h1>
                <p className="text-sm text-muted-foreground sm:text-base">Resumo de tráfego pago por cliente, em PDF e link</p>
              </div>
              <Button className="shrink-0 gap-2" onClick={() => setOpen(true)}>
                <Plus className="h-4 w-4" />
                <span className="hidden sm:inline">Novo relatório</span>
              </Button>
            </div>

            <div className="flex gap-2">
              <Select value={clientFilter} onValueChange={setClientFilter}>
                <SelectTrigger className="flex-1 bg-secondary border-border"><SelectValue placeholder="Cliente" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos os clientes</SelectItem>
                  {clients.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
                </SelectContent>
              </Select>
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-36 bg-secondary border-border"><SelectValue placeholder="Status" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos</SelectItem>
                  <SelectItem value="rascunho">Rascunho</SelectItem>
                  <SelectItem value="enviado">Enviado</SelectItem>
                  <SelectItem value="visualizado">Visualizado</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {loading ? (
              <div className="flex justify-center py-12"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
            ) : filtered.length === 0 ? (
              <div className="rounded-lg border border-dashed border-border py-12 text-center text-sm text-muted-foreground">
                {reports.length === 0 ? 'Nenhum relatório ainda.' : 'Nenhum relatório com esses filtros.'}
                <div className="mt-3">
                  <Button variant="outline" size="sm" onClick={() => setOpen(true)}>Criar o primeiro relatório</Button>
                </div>
              </div>
            ) : (
              <>
                {filtered.length > 0 && (
                  <button
                    type="button"
                    onClick={toggleAll}
                    className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"
                  >
                    <Checkbox checked={allSelected} aria-label="Selecionar todos os relatórios" />
                    {allSelected ? 'Desmarcar todos' : filtered.length === 1 ? 'Selecionar o relatório' : `Selecionar todos os ${filtered.length} relatórios`}
                  </button>
                )}
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {filtered.map((r) => (
                    <div
                      key={r.id}
                      className={cn(
                        'flex items-center gap-3 rounded-lg border bg-card p-3 transition-colors',
                        selected.has(r.id) ? 'border-primary bg-primary/5' : 'border-border',
                      )}
                    >
                      <Checkbox
                        checked={selected.has(r.id)}
                        onCheckedChange={() => toggle(r.id)}
                        aria-label={`Selecionar relatório de ${r.client_name}`}
                        className="h-5 w-5 shrink-0"
                      />
                      <Link href={`/relatorios/${r.id}`} className="flex min-w-0 flex-1 items-center gap-3">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                          <FileText className="h-5 w-5" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="break-words text-sm font-medium">{r.client_name || 'Cliente'}</p>
                          <p className="text-xs text-muted-foreground">
                            {fmtBR(r.period_start)} a {fmtBR(r.period_end)}
                            {r.status === 'rascunho' && !r.whatsapp_group_name && ' · sem grupo de WhatsApp'}
                          </p>
                        </div>
                        <Badge variant="outline" className={cn('shrink-0 text-xs', STATUS_STYLE[r.status])}>
                          {STATUS_LABEL[r.status]}
                        </Badge>
                        <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                      </Link>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>

          {/* Barra fixa: aparece quando há relatórios marcados */}
          {selected.size > 0 && (
            <div className="fixed inset-x-0 bottom-[var(--bottom-nav)] z-40 border-t border-border bg-card/95 p-3 backdrop-blur">
              <div className="mx-auto flex max-w-3xl flex-wrap items-center gap-2">
                <span className="text-sm font-medium">{selected.size} selecionado{selected.size > 1 ? 's' : ''}</span>
                <Button variant="ghost" size="sm" onClick={() => setSelected(new Set())}>Limpar</Button>
                <Button
                  variant="outline"
                  className="ml-auto gap-2 border-destructive/40 text-destructive hover:bg-destructive/10 hover:text-destructive"
                  onClick={() => { setDelError(null); setDelOpen(true) }}
                >
                  <Trash2 className="h-4 w-4" /> Apagar{selected.size > 1 ? ` (${selected.size})` : ''}
                </Button>
                <Button
                  className="gap-2"
                  onClick={openSend}
                  disabled={sendable.length === 0}
                  title={sendable.length === 0 ? 'Só rascunho de cliente com grupo de WhatsApp pode ser enviado' : undefined}
                >
                  <Send className="h-4 w-4" /> Enviar ao cliente{sendable.length > 0 && sendable.length !== selected.size ? ` (${sendable.length})` : ''}
                </Button>
              </div>
            </div>
          )}

          <AlertDialog open={delOpen} onOpenChange={(v) => !deleting && setDelOpen(v)}>
            <AlertDialogContent className="bg-card border-border">
              <AlertDialogHeader>
                <AlertDialogTitle>
                  Apagar {selected.size === 1 ? 'este relatório' : `estes ${selected.size} relatórios`}?
                </AlertDialogTitle>
                <AlertDialogDescription>
                  O link {selected.size === 1 ? 'dele deixa' : 'deles deixa'} de funcionar e a ação não pode ser desfeita.
                  {alreadySent > 0 && (
                    <span className="mt-2 block font-medium text-destructive">
                      Atenção: {alreadySent === 1 ? '1 já foi enviado' : `${alreadySent} já foram enviados`} ao cliente. O cliente que abrir o link vai ver "não encontrado".
                    </span>
                  )}
                </AlertDialogDescription>
              </AlertDialogHeader>
              {delError && <p className="text-sm text-destructive">{delError}</p>}
              <AlertDialogFooter>
                <AlertDialogCancel disabled={deleting}>Cancelar</AlertDialogCancel>
                <Button variant="destructive" disabled={deleting} onClick={confirmDelete} className="gap-2">
                  {deleting && <Loader2 className="h-4 w-4 animate-spin" />}
                  Apagar
                </Button>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>

          <Dialog open={sendOpen} onOpenChange={closeSend}>
            <DialogContent className="max-h-[90vh] w-[95vw] overflow-y-auto sm:max-w-lg bg-card border-border">
              <DialogHeader>
                <DialogTitle>{sendResults ? 'Resultado do envio' : 'Enviar relatórios ao cliente'}</DialogTitle>
                <DialogDescription>
                  {sendResults
                    ? 'O que falhou continua marcado para você tentar de novo.'
                    : 'A mensagem sai agora, no WhatsApp, para o grupo de cada cliente abaixo.'}
                </DialogDescription>
              </DialogHeader>

              {sendResults ? (
                <ul className="space-y-1.5 text-sm">
                  {sendResults.map((x) => (
                    <li key={x.report_id} className="flex items-start gap-2">
                      {x.ok ? <Check className="mt-0.5 h-4 w-4 shrink-0 text-success" /> : <X className="mt-0.5 h-4 w-4 shrink-0 text-destructive" />}
                      <span>
                        <span className="font-medium">{x.client_name}</span>
                        {x.ok ? ' · enviado' : <span className="text-destructive"> · {x.error}</span>}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <>
                  <ul className="max-h-40 space-y-1 overflow-y-auto rounded-md border border-border bg-secondary/50 p-3 text-sm">
                    {sendable.map((r) => (
                      <li key={r.id} className="flex justify-between gap-3">
                        <span className="truncate font-medium">{r.client_name}</span>
                        <span className="truncate text-muted-foreground">{r.whatsapp_group_name}</span>
                      </li>
                    ))}
                  </ul>
                  <div className="grid gap-2">
                    <div className="flex items-center justify-between">
                      <Label>O que enviar no relatório</Label>
                      <div className="flex gap-1">
                        <Button type="button" variant="ghost" size="sm" onClick={() => setSendHidden(new Set())}>Marcar tudo</Button>
                        <Button type="button" variant="ghost" size="sm" onClick={() => setSendHidden(new Set(sendKeys))}>Desmarcar</Button>
                      </div>
                    </div>
                    <div className="max-h-56 space-y-3 overflow-y-auto rounded-md border border-border bg-secondary/50 p-3">
                      {sendGroups.map((g) => (
                        <div key={g.title}>
                          <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{g.title}</p>
                          <div className="grid gap-1.5 sm:grid-cols-2">
                            {g.items.map((i) => (
                              <label key={i.key} className="flex cursor-pointer items-center gap-2 text-sm">
                                <Checkbox checked={!sendHidden.has(i.key)} onCheckedChange={() => toggleSendKey(i.key)} />
                                {i.label}
                              </label>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Vale para {sendable.length === 1 ? 'o relatório marcado' : `os ${sendable.length} relatórios marcados`}. Métrica que o cliente não tem não aparece.
                    </p>
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="msg">Mensagem</Label>
                    <Textarea
                      id="msg"
                      rows={5}
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      className="bg-secondary border-border"
                    />
                    <p className="text-xs text-muted-foreground">
                      {'{cliente}'}, {'{periodo}'} e {'{link}'} são trocados em cada envio.
                    </p>
                  </div>
                  {sendError && <p className="text-sm text-destructive">{sendError}</p>}
                  <Button onClick={confirmSend} disabled={sending} className="w-full gap-2">
                    {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                    {sending ? 'Enviando...' : `Enviar para ${sendable.length} grupo${sendable.length > 1 ? 's' : ''}`}
                  </Button>
                </>
              )}
            </DialogContent>
          </Dialog>

          <Dialog open={open} onOpenChange={setOpen}>
            <DialogContent className="w-[95vw] sm:max-w-md bg-card border-border">
              <DialogHeader>
                <DialogTitle>Novo relatório</DialogTitle>
                <DialogDescription>Os números são congelados na hora de gerar.</DialogDescription>
              </DialogHeader>

              <div className="grid gap-2">
                <Label>Cliente</Label>
                <Select value={clientId} onValueChange={setClientId}>
                  <SelectTrigger className="bg-secondary border-border"><SelectValue placeholder="Escolha o cliente" /></SelectTrigger>
                  <SelectContent>
                    {clients.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>

              <div className="grid gap-2">
                <Label>Período</Label>
                <div className="flex flex-wrap gap-2">
                  {([
                    { value: 'semana', label: 'Semana passada' },
                    { value: 'anterior', label: 'Mês anterior' },
                    { value: 'este', label: 'Este mês' },
                    { value: 'custom', label: 'Personalizado' },
                  ] as const).map((o) => (
                    <button
                      key={o.value}
                      type="button"
                      onClick={() => choosePreset(o.value)}
                      className={cn(
                        'rounded-full border px-4 h-9 text-sm transition-colors',
                        preset === o.value ? 'border-primary bg-primary/10 font-medium' : 'border-border bg-secondary text-muted-foreground',
                      )}
                    >
                      {o.label}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <Input type="date" value={range.start} disabled={preset !== 'custom'}
                    onChange={(e) => setRange((r) => ({ ...r, start: e.target.value }))} className="bg-secondary border-border" />
                  <Input type="date" value={range.end} disabled={preset !== 'custom'}
                    onChange={(e) => setRange((r) => ({ ...r, end: e.target.value }))} className="bg-secondary border-border" />
                </div>
                <p className="text-xs text-muted-foreground">Compara com o período de mesma duração logo antes.</p>
              </div>

              {error && <p className="text-sm text-destructive">{error}</p>}

              <Button onClick={handleCreate} disabled={isPending} className="w-full">
                {isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Gerar relatório'}
              </Button>
            </DialogContent>
          </Dialog>
        </AppShell>
      </ModuleAccessWrapper>
    </ProtectedRoute>
  )
}
