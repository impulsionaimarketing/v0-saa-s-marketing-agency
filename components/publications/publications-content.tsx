'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { format } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { ExternalLink, Film, ImageIcon, Images, Instagram, Plus, Smartphone } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  deletePublication, getPublications, getPublishingStatus, getReadyProductions, publishNow, savePublication, setPublicationStatus,
  type Publication, type PublicationInput, type PublicationStatus, type ReadyProduction,
} from '@/lib/data/publications'
import { getClients } from '@/lib/data/clients'
import { useCreateParam } from '@/lib/hooks/use-create-param'
import { PublicationDialog } from './publication-dialog'
import { TikTokAccountsDialog } from './tiktok-accounts-dialog'
import { FilterPill, PillRow, StatusTag } from '@/components/shared/screen-kit'
import { cn } from '@/lib/utils'
import { FORMATS, STATUS_LABEL, STATUS_TONE } from './publication-meta'

const ALL = '__all__'
const FORMAT_ICON = { reels: Film, imagem: ImageIcon, carrossel: Images, story: Smartphone }

export function PublicationsContent() {
  const [items, setItems] = useState<Publication[]>([])
  const [loading, setLoading] = useState(true)
  const [notice, setNotice] = useState<string | null>(null)
  const [clients, setClients] = useState<{ id: string; name: string }[]>([])
  const [ready, setReady] = useState<ReadyProduction[]>([])
  const [tab, setTab] = useState<'todas' | PublicationStatus>('todas')
  const [clientFilter, setClientFilter] = useState(ALL)
  const [open, setOpen] = useState(false)
  const [tiktokOpen, setTiktokOpen] = useState(false)
  const [editing, setEditing] = useState<Publication | null>(null)
  const [connection, setConnection] = useState<{ ready: boolean; message: string } | null>(null)
  const [sending, setSending] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    const [r, rp] = await Promise.all([getPublications(), getReadyProductions().catch(() => [])])
    setItems(r.items)
    setReady(rp)
    setNotice(r.error ? `Erro ao carregar publicações: ${r.error}` : null)
    setLoading(false)
  }, [])

  useEffect(() => { load() }, [load])
  useCreateParam(() => { setEditing(null); setOpen(true) })
  useEffect(() => { getPublishingStatus().then(setConnection).catch(() => {}) }, [])
  // Enquanto houver envio em andamento, atualiza a tela sozinha
  const inProgress = items.some((i) => i.status === 'publicando')
  useEffect(() => {
    if (!inProgress) return
    const t = setInterval(load, 20000)
    return () => clearInterval(t)
  }, [inProgress, load])
  useEffect(() => {
    getClients().then((c) => setClients(c.map((x) => ({ id: x.id, name: x.name })))).catch(() => {})
  }, [])

  const counts = useMemo(() => {
    const c: Record<string, number> = { todas: items.length }
    for (const i of items) c[i.status] = (c[i.status] || 0) + 1
    return c
  }, [items])

  const sendNow = async (e: React.MouseEvent, p: Publication) => {
    e.stopPropagation()
    const account = p.platform === 'tiktok' ? 'a conta do TikTok' : p.instagram_username ? `@${p.instagram_username.replace(/^@/, '')}` : 'a conta escolhida'
    if (!window.confirm(`Publicar "${p.title}" agora em ${account}?`)) return
    setSending(p.id)
    setNotice(null)
    const r = await publishNow(p.id).catch((err) => ({ ok: false, error: String(err?.message || err) }))
    await load()
    if (!r.ok) setNotice(r.error || 'Erro ao publicar')
    setSending(null)
  }

  const filtered = items.filter((i) =>
    (tab === 'todas' || i.status === tab) && (clientFilter === ALL || i.client_id === clientFilter))

  const onSave = async (p: PublicationInput) => {
    const r = await savePublication(p)
    if (!r.ok) return r.error || 'Erro ao salvar'
    await load()
    return null
  }

  // Grava e envia na hora. Vídeo termina nas rodadas seguintes (fica "Publicando")
  const onPublishNow = async (p: PublicationInput) => {
    const saved = await savePublication({ ...p, status: 'pronta' })
    if (!saved.ok) return { error: saved.error || 'Erro ao salvar' }
    const r = await publishNow(saved.id!).catch((err) => ({ ok: false, error: String(err?.message || err) }))
    await load()
    return { id: saved.id, error: r.ok ? undefined : r.error || 'Erro ao publicar' }
  }

  const quick = async (e: React.MouseEvent, p: Publication, status: PublicationStatus) => {
    e.stopPropagation()
    if (status === 'agendada' && !p.scheduled_at) { setEditing(p); setOpen(true); return }
    if ((status === 'pronta' || status === 'agendada') && p.media.length === 0) { setEditing(p); setOpen(true); return }
    const r = await setPublicationStatus(p.id, status)
    if (!r.ok) setNotice(r.error || 'Erro ao atualizar')
    await load()
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Publicações</h1>
          <p className="hidden text-muted-foreground sm:block">Vídeo, legenda e conta de cada post pronto, até a hora de publicar</p>
        </div>
        <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto">
          <Button variant="outline" onClick={() => setTiktokOpen(true)}>Contas TikTok</Button>
          <Button onClick={() => { setEditing(null); setOpen(true) }}><Plus className="h-4 w-4" />Nova publicação</Button>
        </div>
      </div>

      {connection && (
        <div className={`flex items-start gap-2 rounded-lg border px-3 py-2 text-sm ${connection.ready ? 'border-green-500/40 bg-green-500/10' : 'border-amber-500/40 bg-amber-500/10'}`}>
          <Instagram className={`mt-0.5 h-4 w-4 shrink-0 ${connection.ready ? 'text-green-600' : 'text-amber-600'}`} />
          <span>{connection.ready ? connection.message : `Publicação automática indisponível: ${connection.message}`}</span>
        </div>
      )}

      {notice && (
        <div role="alert" className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">{notice}</div>
      )}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div role="group" aria-label="Situação" className="scrollbar-hide -mx-3 flex gap-2 overflow-x-auto px-3 sm:mx-0 sm:flex-wrap sm:px-0">
          {(['todas', 'rascunho', 'pronta', 'agendada', 'publicada', 'falhou'] as const).map((s) => (
            <button
              key={s}
              type="button"
              aria-pressed={tab === s}
              onClick={() => setTab(s)}
              className={cn(
                'h-11 shrink-0 rounded-full border px-4 text-sm font-semibold transition-colors sm:h-9',
                tab === s ? 'border-foreground bg-foreground text-background' : 'border-border text-muted-foreground hover:text-foreground',
              )}
            >
              {s === 'todas' ? 'Todas' : STATUS_LABEL[s]} {counts[s] || 0}
            </button>
          ))}
        </div>
        <PillRow>
          <FilterPill
            label="Cliente"
            value={clientFilter}
            onChange={setClientFilter}
            allValue={ALL}
            options={[{ value: ALL, label: 'Todos os clientes' }, ...clients.map((c) => ({ value: c.id, label: c.name }))]}
          />
        </PillRow>
      </div>

      {loading && items.length === 0 ? (
        <p className="py-10 text-center text-sm text-muted-foreground">Carregando...</p>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed py-14 text-center text-sm text-muted-foreground">
          Nenhuma publicação aqui.
          {ready.filter((r) => !r.already_queued).length > 0 && (
            <p className="mt-1">Há {ready.filter((r) => !r.already_queued).length} produção(ões) aprovada(s) esperando para entrar na fila.</p>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {filtered.map((p) => {
            const Icon = FORMAT_ICON[p.format]
            const first = p.media[0]
            const thumb = p.cover_url || (first?.type === 'image' ? first.url : null)
            return (
              <div key={p.id} onClick={() => { setEditing(p); setOpen(true) }}
                className="flex cursor-pointer gap-3 rounded-2xl border bg-card p-3 transition-colors hover:bg-muted/40">
                <div className="h-28 w-20 shrink-0 overflow-hidden rounded-lg bg-muted">
                  {thumb ? <img src={thumb} alt="" className="h-full w-full object-cover" />
                    : first?.type === 'video' ? <video src={first.url} className="h-full w-full object-cover" muted preload="metadata" />
                    : <div className="flex h-full items-center justify-center text-muted-foreground"><Icon className="h-6 w-6" /></div>}
                </div>
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <StatusTag tone={STATUS_TONE[p.status]}>{STATUS_LABEL[p.status]}</StatusTag>
                    <span className="inline-flex items-center gap-1 text-xs text-muted-foreground"><Icon className="h-3.5 w-3.5" />{FORMATS[p.format]}</span>
                    {p.platform === 'tiktok' && <span className="whitespace-nowrap rounded-full bg-black px-2 py-0.5 text-[11px] font-medium text-white">TikTok{p.options?.tiktok?.mode === 'direto' ? '' : ' · rascunho'}</span>}
                  </div>
                  <p className="line-clamp-2 font-semibold leading-snug">{p.title}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {p.client_name || 'Sem cliente'}{p.platform !== 'tiktok' && p.instagram_username ? ` · @${p.instagram_username.replace(/^@/, '')}` : ''}
                  </p>
                  <p className="line-clamp-2 text-xs text-muted-foreground">{p.caption || 'Sem legenda'}</p>
                  {p.status === 'falhou' && p.error_message && <p className="line-clamp-2 text-xs text-destructive">{p.error_message}</p>}
                  <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-1">
                    <span className="text-xs">
                      {p.scheduled_at ? format(new Date(p.scheduled_at), "dd/MM 'às' HH:mm", { locale: ptBR }) : 'Sem data'}
                    </span>
                    <div className="flex flex-wrap items-center gap-1">
                      {p.post_url && (
                        <a href={p.post_url} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}
                          aria-label="Abrir post" className="text-muted-foreground hover:text-foreground"><ExternalLink className="h-4 w-4" /></a>
                      )}
                      {p.status === 'rascunho' && <Button size="sm" variant="outline" className="h-10 px-3 text-sm sm:h-7 sm:px-2 sm:text-xs" onClick={(e) => quick(e, p, 'pronta')}>Marcar pronta</Button>}
                      {p.status === 'pronta' && <Button size="sm" variant="outline" className="h-10 px-3 text-sm sm:h-7 sm:px-2 sm:text-xs" onClick={(e) => quick(e, p, 'agendada')}>Agendar</Button>}
                      {(p.platform === 'tiktok' || connection?.ready) && (p.status === 'pronta' || p.status === 'agendada' || p.status === 'falhou') && (
                        <Button size="sm" className="h-10 px-3 text-sm sm:h-7 sm:px-2 sm:text-xs" disabled={sending !== null} onClick={(e) => sendNow(e, p)}>
                          {sending === p.id ? 'Enviando...' : 'Publicar agora'}
                        </Button>
                      )}
                      {(p.status === 'agendada' || p.status === 'falhou') && <Button size="sm" variant="outline" className="h-10 px-3 text-sm sm:h-7 sm:px-2 sm:text-xs" onClick={(e) => quick(e, p, 'publicada')}>Marcar publicada</Button>}
                    </div>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}

      <TikTokAccountsDialog open={tiktokOpen} onOpenChange={setTiktokOpen} clients={clients} />
      <PublicationDialog
        open={open} onOpenChange={setOpen} item={editing}
        clients={clients} readyProductions={ready}
        onSave={onSave}
        onPublishNow={onPublishNow}
        onDelete={async (id) => { await deletePublication(id); await load() }}
      />
    </div>
  )
}
