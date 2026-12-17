'use client'

import { useEffect, useRef, useState } from 'react'
import { format } from 'date-fns'
import { Clapperboard, CircleDashed, GalleryHorizontal, Image as ImageLucide, Loader2, Send, Trash2, Upload, X } from 'lucide-react'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { uploadFile } from '@/lib/upload-client'
import { UsernameInput } from './username-input'
import { PostPreview } from './post-preview'
import { toJpeg } from './to-jpeg'
import {
  getClientInstagramAccounts, getProfileSuggestions, type ProfileSuggestion,
  type Publication, type PublicationFormat, type PublicationInput,
  type PublicationMedia, type PublicationStatus, type ReadyProduction,
} from '@/lib/data/publications'
import { listTikTokAccounts, type TikTokAccount } from '@/lib/data/tiktok'
import { CAPTION_LIMIT, FORMATS, STATUS_LABEL } from './publication-meta'

interface Props {
  open: boolean
  onOpenChange: (o: boolean) => void
  item: Publication | null
  clients: { id: string; name: string }[]
  readyProductions: ReadyProduction[]
  onSave: (p: PublicationInput) => Promise<string | null> // retorna mensagem de erro ou null
  onDelete: (id: string) => void
  onPublishNow: (p: PublicationInput) => Promise<{ id?: string; error?: string }>
}

const NONE = '__none__'

// Publicação direta no TikTok depende da aprovação do app (escopo video.publish) e da tela de
// privacidade. Enquanto isso, o envio é sempre como rascunho no app da conta.
const TIKTOK_DIRECT_ENABLED = false

const FORMAT_ICONS = { reels: Clapperboard, imagem: ImageLucide, carrossel: GalleryHorizontal, story: CircleDashed }

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3 rounded-xl border bg-card/40 p-4">
      <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{title}</h3>
      {children}
    </section>
  )
}

export function PublicationDialog({ open, onOpenChange, item, clients, readyProductions, onSave, onDelete, onPublishNow }: Props) {
  const [suggestions, setSuggestions] = useState<ProfileSuggestion[]>([])
  const [publishing, setPublishing] = useState(false)
  // publicação nova que já foi gravada numa tentativa de publicar: não criar outra
  const [savedId, setSavedId] = useState<string | undefined>()
  const [title, setTitle] = useState('')
  const [caption, setCaption] = useState('')
  const [formatSel, setFormatSel] = useState<PublicationFormat>('reels')
  const [status, setStatus] = useState<PublicationStatus>('rascunho')
  const [clientId, setClientId] = useState(NONE)
  const [accounts, setAccounts] = useState<{ username: string; account_id: string }[]>([])
  const [accountSel, setAccountSel] = useState(NONE)
  const [platform, setPlatform] = useState<'instagram' | 'tiktok'>('instagram')
  const [tiktokAccounts, setTiktokAccounts] = useState<TikTokAccount[]>([])
  const [tiktokSel, setTiktokSel] = useState(NONE)
  const [tiktokMode, setTiktokMode] = useState<'rascunho' | 'direto'>('rascunho')
  const [tiktokNoComments, setTiktokNoComments] = useState(false)
  const [media, setMedia] = useState<PublicationMedia[]>([])
  const [coverUrl, setCoverUrl] = useState('')
  const [date, setDate] = useState('')
  const [time, setTime] = useState('12:00')
  const [postUrl, setPostUrl] = useState('')
  const [notes, setNotes] = useState('')
  const [collab, setCollab] = useState<string[]>([])
  const [tags, setTags] = useState<string[]>([])
  const [productionId, setProductionId] = useState<string | null>(null)
  const [uploading, setUploading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const coverRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!open) return
    setError(null)
    setSavedId(undefined)
    getProfileSuggestions().then(setSuggestions).catch(() => {})
    setTitle(item?.title || '')
    setCaption(item?.caption || '')
    setFormatSel(item?.format || 'reels')
    setStatus(item?.status || 'rascunho')
    setClientId(item?.client_id || NONE)
    setAccountSel(item?.instagram_username || NONE)
    setPlatform(item?.platform === 'tiktok' ? 'tiktok' : 'instagram')
    setTiktokSel(item?.tiktok_account_id || NONE)
    setTiktokMode(TIKTOK_DIRECT_ENABLED && item?.options?.tiktok?.mode === 'direto' ? 'direto' : 'rascunho')
    setTiktokNoComments(!!item?.options?.tiktok?.disable_comment)
    setMedia(item?.media || [])
    setCoverUrl(item?.cover_url || '')
    const d = item?.scheduled_at ? new Date(item.scheduled_at) : null
    setDate(d ? format(d, 'yyyy-MM-dd') : '')
    setTime(d ? format(d, 'HH:mm') : '12:00')
    setPostUrl(item?.post_url || '')
    setNotes(item?.notes || '')
    setCollab(item?.options?.collaborators || [])
    setTags(item?.options?.user_tags || [])
    setProductionId(item?.production_id || null)
  }, [open, item])

  // Contas de TikTok do cliente escolhido
  useEffect(() => {
    if (clientId === NONE) { setTiktokAccounts([]); return }
    let cancelled = false
    listTikTokAccounts(clientId).then((a) => {
      if (cancelled) return
      setTiktokAccounts(a)
      setTiktokSel((cur) => (cur !== NONE && a.some((x) => x.id === cur) ? cur : a.length === 1 ? a[0].id : NONE))
    }).catch(() => {})
    return () => { cancelled = true }
  }, [clientId])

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

  // sem título interno, usa o começo da legenda para identificar na lista
  const autoTitle = title.trim() || caption.trim().split('\n')[0].slice(0, 60) || `${FORMATS[formatSel]} sem título`

  const isTikTok = platform === 'tiktok'
  const tiktokAccount = tiktokAccounts.find((a) => a.id === tiktokSel)
  const accountLabel = isTikTok
    ? (tiktokAccount?.username ? `@${tiktokAccount.username}` : tiktokAccount?.display_name || 'a conta escolhida')
    : accountSel === NONE ? 'a conta escolhida' : `@${accountSel.replace(/^@/, '')}`
  const accountMissing = isTikTok ? tiktokSel === NONE : accountSel === NONE

  const choosePlatform = (next: 'instagram' | 'tiktok') => {
    setPlatform(next)
    if (next === 'tiktok' && formatSel === 'story') setFormatSel('reels')
  }

  const buildInput = (): PublicationInput => {
    const acc = accounts.find((a) => a.username === accountSel)
    return {
      id: item?.id || savedId,
      client_id: clientId === NONE ? null : clientId,
      production_id: productionId,
      platform,
      tiktok_account_id: isTikTok && tiktokSel !== NONE ? tiktokSel : null,
      instagram_username: isTikTok || accountSel === NONE ? null : accountSel,
      instagram_account_id: isTikTok ? null : acc?.account_id || null,
      format: formatSel,
      title: autoTitle,
      caption: caption.trim() || null,
      media,
      cover_url: coverUrl || null,
      status,
      scheduled_at: date ? new Date(`${date}T${time || '12:00'}`).toISOString() : null,
      post_url: postUrl.trim() || null,
      notes: notes.trim() || null,
      options: isTikTok
        ? { tiktok: { mode: tiktokMode, disable_comment: tiktokNoComments } }
        : {
            collaborators: formatSel === 'story' ? [] : collab,
            user_tags: tags,
          },
    }
  }

  const submit = async () => {
    setSaving(true)
    setError(null)
    const err = await onSave(buildInput())
    setSaving(false)
    if (err) setError(err)
    else onOpenChange(false)
  }

  const publish = async () => {
    const where = isTikTok
      ? `${accountLabel} (TikTok, ${tiktokMode === 'direto' ? 'publicação direta' : 'como rascunho no app'})`
      : accountLabel
    if (!window.confirm(`Publicar "${autoTitle}" agora em ${where}?`)) return
    setPublishing(true)
    setError(null)
    const r = await onPublishNow(buildInput())
    setPublishing(false)
    setSavedId(r.id || savedId)
    if (r.error) setError(r.error)
    else onOpenChange(false)
  }

  const importable = readyProductions.filter((p) => !p.already_queued)

  const vertical = formatSel === 'reels' || formatSel === 'story'

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[92vh] flex-col gap-0 overflow-hidden p-0 sm:max-w-4xl">
        <DialogHeader className="border-b px-6 py-4">
          <DialogTitle>{item ? 'Editar publicação' : 'Nova publicação'}</DialogTitle>
        </DialogHeader>

        <div className="grid min-h-0 flex-1 overflow-y-auto md:grid-cols-[minmax(0,1fr)_300px]">
          <div className="space-y-4 p-4 sm:p-6">
            {!item && importable.length > 0 && (
              <div className="space-y-1.5 rounded-xl border border-dashed border-primary/50 bg-primary/5 p-4">
                <Label>Puxar de uma produção aprovada</Label>
                <Select value={productionId ?? NONE} onValueChange={(v) => v !== NONE && importProduction(v)}>
                  <SelectTrigger className="w-full"><SelectValue placeholder="Escolher produção" /></SelectTrigger>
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

            <Section title="Onde publicar">
              <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Rede">
                {(['instagram', 'tiktok'] as const).map((k) => (
                  <button key={k} type="button" role="radio" aria-checked={platform === k}
                    onClick={() => choosePlatform(k)}
                    className={`rounded-lg border py-2 text-sm font-medium transition-colors ${platform === k ? 'border-primary bg-primary/10 text-foreground' : 'text-muted-foreground hover:bg-muted/60'}`}>
                    {k === 'instagram' ? 'Instagram' : 'TikTok'}
                  </button>
                ))}
              </div>
              <div className={`grid gap-2 ${isTikTok ? 'grid-cols-3' : 'grid-cols-4'}`} role="radiogroup" aria-label="Formato">
                {Object.entries(FORMATS).filter(([k]) => !(isTikTok && k === 'story')).map(([k, v]) => {
                  const Icon = FORMAT_ICONS[k as PublicationFormat]
                  const active = formatSel === k
                  return (
                    <button key={k} type="button" role="radio" aria-checked={active}
                      onClick={() => setFormatSel(k as PublicationFormat)}
                      className={`flex flex-col items-center gap-1 rounded-lg border py-2.5 text-xs font-medium transition-colors ${active ? 'border-primary bg-primary/10 text-foreground' : 'text-muted-foreground hover:bg-muted/60'}`}>
                      <Icon className={`h-5 w-5 ${active ? 'text-primary' : ''}`} />
                      {v}
                    </button>
                  )
                })}
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="min-w-0 space-y-1.5">
                  <Label>Cliente</Label>
                  <Select value={clientId} onValueChange={setClientId}>
                    <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value={NONE}>Sem cliente</SelectItem>
                      {clients.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="min-w-0 space-y-1.5">
                  <Label>{isTikTok ? 'Conta do TikTok' : 'Conta do Instagram'}</Label>
                  {isTikTok ? (
                    <Select value={tiktokSel} onValueChange={setTiktokSel} disabled={clientId === NONE}>
                      <SelectTrigger className="w-full"><SelectValue placeholder={clientId === NONE ? 'Escolha o cliente' : 'Escolher conta'} /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value={NONE}>{tiktokAccounts.length ? 'Escolher conta' : 'Nenhuma conta conectada'}</SelectItem>
                        {tiktokAccounts.map((a) => (
                          <SelectItem key={a.id} value={a.id}>{a.username ? `@${a.username}` : a.display_name || 'Conta do TikTok'}{a.expired ? ' (reconectar)' : ''}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  ) : (
                  <Select value={accountSel} onValueChange={setAccountSel} disabled={clientId === NONE}>
                    <SelectTrigger className="w-full"><SelectValue placeholder={clientId === NONE ? 'Escolha o cliente' : 'Escolher @'} /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value={NONE}>{accounts.length ? 'Escolher @' : 'Sem @ cadastrado'}</SelectItem>
                      {accounts.map((a) => <SelectItem key={a.username} value={a.username}>@{a.username.replace(/^@/, '')}</SelectItem>)}
                    </SelectContent>
                  </Select>
                  )}
                  {isTikTok && clientId !== NONE && tiktokAccounts.length === 0 && (
                    <p className="text-xs text-muted-foreground">Conecte a conta em "Contas TikTok", na tela de Publicações.</p>
                  )}
                </div>
              </div>
              <div className="space-y-1.5">
                <Label>Título interno (opcional)</Label>
                <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Ex: Reels clareamento – novembro" />
              </div>
            </Section>

            <Section title="Conteúdo">
              <div className="space-y-2">
                <Label>{formatSel === 'carrossel' ? 'Imagens e vídeos do carrossel' : formatSel === 'imagem' ? 'Imagem' : 'Vídeo'}</Label>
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
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => { e.preventDefault(); addFiles(e.dataTransfer.files) }}
                    className={`flex h-24 flex-col items-center justify-center gap-1 rounded-lg border border-dashed text-xs text-muted-foreground hover:border-primary/60 hover:bg-primary/5 ${media.length ? 'w-24' : 'w-full'}`}>
                    {uploading ? <Loader2 className="h-5 w-5 animate-spin" /> : <Upload className="h-5 w-5" />}
                    {uploading ? 'Enviando' : media.length ? 'Enviar' : 'Clique ou arraste o arquivo aqui'}
                  </button>
                </div>
                <input ref={fileRef} type="file" hidden multiple={formatSel === 'carrossel'}
                  accept={formatSel === 'imagem' ? 'image/*' : 'video/*,image/*'}
                  onChange={(e) => addFiles(e.target.files)} />
                {vertical && <p className="text-xs text-muted-foreground">Vídeo vertical 9:16, MP4 ou MOV. 1080×1920 é o ideal.</p>}
              </div>

              {formatSel === 'reels' && !isTikTok && (
                <div className="flex items-center gap-3">
                  {coverUrl && <img src={coverUrl} alt="Capa" className="h-16 w-12 rounded border object-cover" />}
                  <Button type="button" variant="outline" size="sm" onClick={() => coverRef.current?.click()} disabled={uploading}>
                    {coverUrl ? 'Trocar capa' : 'Enviar capa (opcional)'}
                  </Button>
                  {coverUrl && (
                    <Button type="button" variant="ghost" size="icon" aria-label="Remover capa" onClick={() => setCoverUrl('')}>
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  )}
                  <input ref={coverRef} type="file" accept="image/*" hidden onChange={(e) => uploadCover(e.target.files)} />
                </div>
              )}

              {formatSel !== 'story' && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <Label>Legenda</Label>
                    <span className={`text-xs ${caption.length > CAPTION_LIMIT ? 'text-destructive' : 'text-muted-foreground'}`}>
                      {caption.length}/{CAPTION_LIMIT}
                    </span>
                  </div>
                  <Textarea value={caption} onChange={(e) => setCaption(e.target.value)} rows={5}
                    placeholder="Legenda completa, com hashtags e chamada para ação" />
                </div>
              )}
            </Section>

            {isTikTok && (
              <Section title={TIKTOK_DIRECT_ENABLED ? 'Como enviar ao TikTok' : 'Envio ao TikTok'}>
                {TIKTOK_DIRECT_ENABLED && <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Modo de envio">
                  {([['rascunho', 'Rascunho no app'], ['direto', 'Publicar direto']] as const).map(([k, v]) => (
                    <button key={k} type="button" role="radio" aria-checked={tiktokMode === k}
                      onClick={() => setTiktokMode(k)}
                      className={`rounded-lg border py-2 text-sm font-medium transition-colors ${tiktokMode === k ? 'border-primary bg-primary/10 text-foreground' : 'text-muted-foreground hover:bg-muted/60'}`}>
                      {v}
                    </button>
                  ))}
                </div>}
                <p className="text-xs text-muted-foreground">
                  {tiktokMode === 'rascunho'
                    ? 'O conteúdo chega na caixa de entrada do app da conta; a pessoa abre, confere, escolhe música e posta.'
                    : 'Publica sozinho no horário. Enquanto o app do TikTok não passar na auditoria, o post sai como "só eu" (privado).'}
                </p>
                {tiktokMode === 'direto' && (
                  <label className="flex items-center gap-2 text-sm">
                    <input type="checkbox" checked={tiktokNoComments} onChange={(e) => setTiktokNoComments(e.target.checked)} />
                    Desativar comentários
                  </label>
                )}
              </Section>
            )}

            {!isTikTok && <Section title="Perfis">
              {formatSel !== 'story' && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <Label>Convidar para collab</Label>
                    <span className="text-xs text-muted-foreground">{collab.length}/3</span>
                  </div>
                  <UsernameInput suggestions={suggestions} label="Convidar para collab" value={collab} onChange={setCollab} max={3} />
                  <p className="text-xs text-muted-foreground">O perfil convidado precisa aceitar no Instagram.</p>
                </div>
              )}
              <div className="space-y-1.5">
                <Label>Marcar perfis</Label>
                <UsernameInput suggestions={suggestions} label="Marcar perfis" value={tags} onChange={setTags} max={20} />
                {formatSel === 'carrossel' && <p className="text-xs text-muted-foreground">A marcação vai na primeira imagem.</p>}
                {formatSel === 'imagem' && <p className="text-xs text-muted-foreground">As marcações ficam na parte de baixo da imagem.</p>}
              </div>
            </Section>}

            <Section title="Quando">
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <Label>Data</Label>
                  <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <Label>Hora</Label>
                  <Input type="time" value={time} onChange={(e) => setTime(e.target.value)} />
                </div>
                <div className="min-w-0 space-y-1.5">
                  <Label>Status</Label>
                  <Select value={status} onValueChange={(v) => setStatus(v as PublicationStatus)}>
                    <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {Object.entries(STATUS_LABEL).filter(([k]) => k === status || (k !== 'publicando' && k !== 'falhou')).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              {(status === 'publicada' || postUrl) && (
                <div className="space-y-1.5">
                  <Label>Link do post publicado</Label>
                  <Input value={postUrl} onChange={(e) => setPostUrl(e.target.value)} placeholder={isTikTok ? 'https://www.tiktok.com/@.../video/...' : 'https://www.instagram.com/p/...'} />
                </div>
              )}
              <div className="space-y-1.5">
                <Label>Observações internas</Label>
                <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} />
              </div>
            </Section>

            {item?.status === 'falhou' && item.error_message && (
              <p className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                Erro da última tentativa: {item.error_message}
              </p>
            )}
            {error && (
              <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>
            )}
          </div>

          <aside className="hidden border-l bg-muted/20 p-5 md:block">
            <div className="sticky top-5 space-y-3">
              <p className="text-center text-xs font-semibold uppercase tracking-wide text-muted-foreground">Prévia</p>
              <PostPreview format={formatSel} username={isTikTok ? (tiktokAccount?.username || '') : accountSel === NONE ? '' : accountSel} media={media}
                coverUrl={coverUrl} caption={caption} collaborators={formatSel === 'story' || isTikTok ? [] : collab} tags={isTikTok ? [] : tags} />
            </div>
          </aside>
        </div>

        <DialogFooter className="flex-row items-center justify-between gap-2 border-t px-6 py-4 sm:justify-between">
          {item ? (
            <Button variant="ghost" className="text-destructive" onClick={() => { onDelete(item.id); onOpenChange(false) }}>Excluir</Button>
          ) : <span />}
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
            <Button variant={item?.status === 'publicada' ? 'default' : 'secondary'} onClick={submit}
              disabled={saving || publishing || uploading || caption.length > CAPTION_LIMIT}>
              {saving ? 'Salvando...' : 'Salvar'}
            </Button>
            {item?.status !== 'publicada' && item?.status !== 'publicando' && (
              <Button onClick={publish}
                disabled={!media.length || accountMissing || saving || publishing || uploading || caption.length > CAPTION_LIMIT}
                title={!media.length || accountMissing ? 'Escolha a conta e envie a mídia' : undefined}>
                {publishing ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Send className="mr-2 h-4 w-4" />}
                {publishing ? 'Publicando...' : 'Publicar agora'}
              </Button>
            )}
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
