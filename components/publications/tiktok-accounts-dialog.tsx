'use client'

import { useEffect, useState } from 'react'
import { Check, Copy, ExternalLink, Link2, Trash2 } from 'lucide-react'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import {
  createTikTokConnectLink, disconnectTikTok, getTikTokSetup, listTikTokAccounts,
  type TikTokAccount,
} from '@/lib/data/tiktok'

interface Props {
  open: boolean
  onOpenChange: (o: boolean) => void
  clients: { id: string; name: string }[]
}

export function TikTokAccountsDialog({ open, onOpenChange, clients }: Props) {
  const [accounts, setAccounts] = useState<TikTokAccount[]>([])
  const [setup, setSetup] = useState<{ ready: boolean; missing: string[] } | null>(null)
  const [clientId, setClientId] = useState('')
  const [link, setLink] = useState('')
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const load = async () => {
    setAccounts(await listTikTokAccounts())
    setSetup(await getTikTokSetup())
  }

  useEffect(() => {
    if (!open) return
    setLink(''); setError(null); setCopied(false)
    load().catch(() => {})
  }, [open])

  const generate = async (id: string) => {
    setClientId(id)
    setLink(''); setError(null); setCopied(false)
    const r = await createTikTokConnectLink(id)
    if (r.error) setError(r.error)
    else setLink(r.url || '')
  }

  const copy = async () => {
    await navigator.clipboard.writeText(link)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  const remove = async (a: TikTokAccount) => {
    const name = a.username ? `@${a.username}` : a.display_name || 'esta conta'
    if (!window.confirm(`Desconectar ${name}? Publicações agendadas nela vão falhar.`)) return
    const r = await disconnectTikTok(a.id)
    if (!r.ok) setError(r.error || 'Não consegui desconectar')
    await load()
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader><DialogTitle>Contas do TikTok</DialogTitle></DialogHeader>

        {setup && !setup.ready && (
          <p className="rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm">
            Falta configurar: {setup.missing.join(', ')}. Sem isso a conexão não funciona.
          </p>
        )}

        <section className="space-y-2">
          <Label>Conectar uma conta</Label>
          <Select value={clientId} onValueChange={generate}>
            <SelectTrigger className="w-full"><SelectValue placeholder="Escolher o cliente" /></SelectTrigger>
            <SelectContent>
              {clients.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
            </SelectContent>
          </Select>
          {link && (
            <div className="space-y-2 rounded-lg border bg-muted/30 p-3">
              <p className="text-xs text-muted-foreground">
                Mande este link ao cliente (vale 7 dias). Quem abrir entra no TikTok e autoriza a conta dele.
              </p>
              <div className="flex gap-2">
                <input readOnly value={link} onFocus={(e) => e.currentTarget.select()}
                  className="min-w-0 flex-1 rounded-md border bg-background px-2 py-1.5 text-xs" />
                <Button size="sm" variant="outline" onClick={copy}>
                  {copied ? <Check className="mr-1 h-4 w-4" /> : <Copy className="mr-1 h-4 w-4" />}
                  {copied ? 'Copiado' : 'Copiar'}
                </Button>
                <Button size="sm" asChild>
                  <a href={link} target="_blank" rel="noreferrer"><ExternalLink className="mr-1 h-4 w-4" />Abrir</a>
                </Button>
              </div>
            </div>
          )}
        </section>

        {error && <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>}

        <section className="space-y-2">
          <Label>Conectadas ({accounts.length})</Label>
          {accounts.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nenhuma conta conectada ainda.</p>
          ) : (
            <ul className="divide-y rounded-lg border">
              {accounts.map((a) => (
                <li key={a.id} className="flex items-center gap-3 p-3">
                  {a.avatar_url
                    ? <img src={a.avatar_url} alt="" className="h-9 w-9 rounded-full object-cover" />
                    : <div className="flex h-9 w-9 items-center justify-center rounded-full bg-muted"><Link2 className="h-4 w-4" /></div>}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{a.username ? `@${a.username}` : a.display_name || 'Conta do TikTok'}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {a.client_name || 'Sem cliente'}{a.expired ? ' · acesso vencido, conecte de novo' : ''}
                    </p>
                  </div>
                  <Button size="icon" variant="ghost" aria-label="Desconectar" onClick={() => remove(a)}>
                    <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </DialogContent>
    </Dialog>
  )
}
