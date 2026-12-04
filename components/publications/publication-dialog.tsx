'use client'

import { useEffect, useRef, useState } from 'react'
import { format } from 'date-fns'
import { Loader2, Trash2, Upload, X } from 'lucide-react'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { uploadFile } from '@/lib/upload-client'
import { toJpeg } from './to-jpeg'
import {
  getClientInstagramAccounts,
  type Publication, type PublicationFormat, type PublicationInput,
  type PublicationMedia, type PublicationStatus, type ReadyProduction,
} from '@/lib/data/publications'
import { CAPTION_LIMIT, FORMATS, STATUS_LABEL } from './publication-meta'

interface Props {
  open: boolean
  onOpenChange: (o: boolean) => void
  item: Publication | null
  clients: { id: string; name: string }[]
  readyProductions: ReadyProduction[]
  onSave: (p: PublicationInput) => Promise<string | null> // retorna mensagem de erro ou null
  onDelete: (id: string) => void
}

const NONE = '__none__'

export function PublicationDialog({ open, onOpenChange, item, clients, readyProductions, onSave, onDelete }: Props) {
  const [title, setTitle] = useState('')
  const [caption, setCaption] = useState('')
  const [formatSel, setFormatSel] = useState<PublicationFormat>('reels')
  const [status, setStatus] = useState<PublicationStatus>('rascunho')
  const [clientId, setClientId] = useState(NONE)
  const [accounts, setAccounts] = useState<{ username: string; account_id: string }[]>([])
  const [accountSel, setAccountSel] = useState(NONE)
  const [media, setMedia] = useState<PublicationMedia[]>([])
  const [coverUrl, setCoverUrl] = useState('')
  const [date, setDate] = useState('')
  const [time, setTime] = useState('12:00')
  const [postUrl, setPostUrl] = useState('')
  const [notes, setNotes] = useState('')
  const [productionId, setProductionId] = useState<string | null>(null)
  const [uploading, setUploading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const coverRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!open) return
    setError(null)
    setTitle(item?.title || '')
    setCaption(item?.caption || '')
    setFormatSel(item?.format || 'reels')
    setStatus(item?.status || 'rascunho')
    setClientId(item?.client_id || NONE)
    setAccountSel(item?.instagram_username || NONE)
    setMedia(item?.media || [])
    setCoverUrl(item?.cover_url || '')
    const d = item?.scheduled_at ? new Date(item.scheduled_at) : null
    setDate(d ? format(d, 'yyyy-MM-dd') : '')
    setTime(d ? format(d, 'HH:mm') : '12:00')
    setPostUrl(item?.post_url || '')
    setNotes(item?.notes || '')
    setProductionId(item?.production_id || null)
  }, [open, item])

  // Contas de Instagram do cliente escolhido
  useEffect(() => {
    if (clientId === NONE) { setAccounts([]); return }
    let cancelled = false
    getClientInstagramAccounts(clientId).then((a) => {
      if (cancelled) return
      setAccounts(a)
      setAccountSel((cur) => (cur !== NONE && a.some((x) => x.username === cur) ? cur : a.length === 1 ? a[0].username : NONE))
    }).catch(() => {})
    return () => { cancelled = true }
  }, [clientId])

  const importProduction = (id: string) => {
    const p = readyProductions.find((x) => x.id === id)
    if (!p) return
    setProductionId(p.id)
    setTitle(p.title)
    setCaption(p.caption)
    setClientId(p.client_id)
    setMedia(p.media)
    setCoverUrl(p.cover_url || '')
    setFormatSel(p.type === 'Vídeo' ? 'reels' : p.media.length > 1 ? 'carrossel' : 'imagem')
    if (p.post_date) setDate(p.post_date.slice(0, 10))
  }

  const addFiles = async (files: FileList | null) => {
    if (!files?.length) return
    setUploading(true)
    setError(null)
    try {
      const added: PublicationMedia[] = []
      for (const f of Array.from(files)) {
        const { url } = await uploadFile(await toJpeg(f), '/api/publications/upload-token')
        added.push({ url, name: f.name, type: f.type.startsWith('image') ? 'image' : 'video' })
      }
      setMedia((m) => (formatSel === 'carrossel' ? [...m, ...added] : formatSel === 'reels' || formatSel === 'story' ? added.slice(0, 1) : added.slice(0, 1)))
    } catch (e: any) {
      setError(e?.message || 'Falha no upload')
    }
    setUploading(false)
    if (fileRef.current) fileRef.current.value = ''
  }

  const uploadCover = async (files: FileList | null) => {
    if (!files?.[0]) return
    setUploading(true)
    try {
      const { url } = await uploadFile(await toJpeg(files[0]), '/api/publications/upload-token')
      setCoverUrl(url)
    } catch (e: any) { setError(e?.message || 'Falha no upload da capa') }
    setUploading(false)
    if (coverRef.current) coverRef.current.value = ''
  }

  const submit = async () => {
    if (!title.trim()) return
    setSaving(true)
    setError(null)
    const acc = accounts.find((a) => a.username === accountSel)
    const err = await onSave({
      id: item?.id,
      client_id: clientId === NONE ? null : clientId,
      production_id: productionId,
      instagram_username: accountSel === NONE ? null : accountSel,
      instagram_account_id: acc?.account_id || null,
      format: formatSel,
      title: title.trim(),
      caption: caption.trim() || null,
      media,
      cover_url: coverUrl || null,
      status,
      scheduled_at: date ? new Date(`${date}T${time || '12:00'}`).toISOString() : null,
      post_url: postUrl.trim() || null,
      notes: notes.trim() || null,
    })
    setSaving(false)
    if (err) setError(err)
    else onOpenChange(false)
  }

  const importable = readyProductions.filter((p) => !p.already_queued)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{item ? 'Editar publicação' : 'Nova publicação'}</DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          {!item && importable.length > 0 && (
            <div className="space-y-1.5 rounded-lg border border-dashed p-3">
              <Label>Puxar de uma produção aprovada</Label>
              <Select value={productionId ?? NONE} onValueChange={(v) => v !== NONE && importProduction(v)}>
                <SelectTrigger><SelectValue placeholder="Escolher produção" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>Não, criar do zero</SelectItem>
                  {importable.map((p) => (
                    <SelectItem key={p.id} value={p.id}>{p.client_name} · {p.title}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">Traz cliente, vídeo/arte, legenda e data de postagem.</p>
            </div>
          )}

          <div className="space-y-1.5">
            <Label>Título interno</Label>
            <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Ex: Reels clareamento – novembro" />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label>Cliente</Label>
              <Select value={clientId} onValueChange={setClientId}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>Sem cliente</SelectItem>
                  {clients.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Conta do Instagram</Label>
              <Select value={accountSel} onValueChange={setAccountSel} disabled={clientId === NONE}>
                <SelectTrigger><SelectValue placeholder={clientId === NONE ? 'Escolha o cliente' : 'Escolher @'} /></SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>{accounts.length ? 'Escolher @' : 'Cliente sem @ cadastrado'}</SelectItem>
                  {accounts.map((a) => <SelectItem key={a.username} value={a.username}>@{a.username.replace(/^@/, '')}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Formato</Label>
              <Select value={formatSel} onValueChange={(v) => setFormatSel(v as PublicationFormat)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {Object.entries(FORMATS).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-2">
            <Label>{formatSel === 'carrossel' ? 'Imagens/vídeos do carrossel' : formatSel === 'imagem' ? 'Imagem' : 'Vídeo'}</Label>
            <div className="flex flex-wrap gap-2">
              {media.map((m, i) => (
                <div key={m.url + i} className="relative h-24 w-24 overflow-hidden rounded-lg border bg-muted">
                  {m.type === 'image'
                    ? <img src={m.url} alt={m.name || ''} className="h-full w-full object-cover" />
                    : <video src={m.url} className="h-full w-full object-cover" muted preload="metadata" />}
                  <button type="button" aria-label="Remover"
                    onClick={() => setMedia((x) => x.filter((_, j) => j !== i))}
                    className="absolute right-1 top-1 rounded-full bg-black/70 p-0.5 text-white">
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
              <button type="button" onClick={() => fileRef.current?.click()} disabled={uploading}
                className="flex h-24 w-24 flex-col items-center justify-center gap-1 rounded-lg border border-dashed text-xs text-muted-foreground hover:bg-muted/50">
                {uploading ? <Loader2 className="h-5 w-5 animate-spin" /> : <Upload className="h-5 w-5" />}
                {uploading ? 'Enviando' : 'Enviar'}
              </button>
            </div>
            <input ref={fileRef} type="file" hidden multiple={formatSel === 'carrossel'}
              accept={formatSel === 'imagem' ? 'image/*' : 'video/*,image/*'}
              onChange={(e) => addFiles(e.target.files)} />
            {(formatSel === 'reels' || formatSel === 'story') && (
              <p className="text-xs text-muted-foreground">Vídeo vertical 9:16, MP4 ou MOV.</p>
            )}
          </div>

          {formatSel === 'reels' && (
            <div className="space-y-1.5">
              <Label>Capa do Reels (opcional)</Label>
              <div className="flex items-center gap-3">
                {coverUrl && <img src={coverUrl} alt="Capa" className="h-16 w-12 rounded border object-cover" />}
                <Button type="button" variant="outline" size="sm" onClick={() => coverRef.current?.click()} disabled={uploading}>
                  {coverUrl ? 'Trocar capa' : 'Enviar capa'}
                </Button>
                {coverUrl && (
                  <Button type="button" variant="ghost" size="icon" aria-label="Remover capa" onClick={() => setCoverUrl('')}>
                    <Trash2 className="h-4 w-4" />
                  </Button>
                )}
                <input ref={coverRef} type="file" accept="image/*" hidden onChange={(e) => uploadCover(e.target.files)} />
              </div>
            </div>
          )}

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label>Legenda</Label>
              <span className={`text-xs ${caption.length > CAPTION_LIMIT ? 'text-destructive' : 'text-muted-foreground'}`}>
                {caption.length}/{CAPTION_LIMIT}
              </span>
            </div>
            <Textarea value={caption} onChange={(e) => setCaption(e.target.value)} rows={6}
              placeholder="Legenda completa, com hashtags e chamada para ação" />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label>Data</Label>
              <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>Hora</Label>
              <Input type="time" value={time} onChange={(e) => setTime(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>Status</Label>
              <Select value={status} onValueChange={(v) => setStatus(v as PublicationStatus)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {Object.entries(STATUS_LABEL).filter(([k]) => k === status || (k !== 'publicando' && k !== 'falhou')).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>

          {(status === 'publicada' || postUrl) && (
            <div className="space-y-1.5">
              <Label>Link do post publicado</Label>
              <Input value={postUrl} onChange={(e) => setPostUrl(e.target.value)} placeholder="https://www.instagram.com/p/..." />
            </div>
          )}

          <div className="space-y-1.5">
            <Label>Observações internas</Label>
            <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} />
          </div>

          {item?.status === 'falhou' && item.error_message && (
            <p className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
              Erro da última tentativa: {item.error_message}
            </p>
          )}
          {error && (
            <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>
          )}
        </div>

        <DialogFooter className="gap-2 sm:justify-between">
          {item ? (
            <Button variant="ghost" className="text-destructive" onClick={() => { onDelete(item.id); onOpenChange(false) }}>Excluir</Button>
          ) : <span />}
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
            <Button onClick={submit} disabled={!title.trim() || saving || uploading || caption.length > CAPTION_LIMIT}>
              {saving ? 'Salvando...' : 'Salvar'}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
