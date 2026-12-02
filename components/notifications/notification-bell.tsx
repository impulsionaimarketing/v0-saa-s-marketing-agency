'use client'

import { useCallback, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { formatDistanceToNowStrict } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { Bell, CheckCheck, ClipboardList, Clock, AlertTriangle, ThumbsUp, MessageSquareWarning, BellRing } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { cn } from '@/lib/utils'
import { usePush } from './use-push'

interface Item {
  id: string
  type: string
  title: string
  body: string | null
  url: string | null
  read_at: string | null
  created_at: string
}

const ICONS: Record<string, { icon: typeof Bell; className: string }> = {
  task_assigned: { icon: ClipboardList, className: 'bg-primary/15 text-primary' },
  task_due: { icon: Clock, className: 'bg-yellow-500/15 text-yellow-500' },
  task_overdue: { icon: AlertTriangle, className: 'bg-destructive/15 text-destructive' },
  client_approved: { icon: ThumbsUp, className: 'bg-success/15 text-success' },
  client_changes: { icon: MessageSquareWarning, className: 'bg-yellow-500/15 text-yellow-500' },
}

const POLL_MS = 60_000

// Sino do topo: central de notificações do usuário (lidas / não lidas)
export function NotificationBell() {
  const router = useRouter()
  const { status } = usePush()
  const [items, setItems] = useState<Item[]>([])
  const [unread, setUnread] = useState(0)
  const [loaded, setLoaded] = useState(false)
  const [open, setOpen] = useState(false)

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/notifications', { cache: 'no-store' })
      if (!res.ok) return
      const data = await res.json()
      setItems(data.notifications || [])
      setUnread(data.unread || 0)
    } catch {
      // sem rede: mantém o que já estava na tela
    } finally {
      setLoaded(true)
    }
  }, [])

  useEffect(() => {
    load()
    const timer = setInterval(() => document.visibilityState === 'visible' && load(), POLL_MS)
    const onFocus = () => load()
    window.addEventListener('focus', onFocus)
    return () => {
      clearInterval(timer)
      window.removeEventListener('focus', onFocus)
    }
  }, [load])

  // Ao abrir, atualiza na hora
  useEffect(() => {
    if (open) load()
  }, [open, load])

  const markRead = async (body: { id?: string; all?: boolean }) => {
    await fetch('/api/notifications/read', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }).catch(() => {})
  }

  const markAll = async () => {
    setItems((prev) => prev.map((n) => ({ ...n, read_at: n.read_at || new Date().toISOString() })))
    setUnread(0)
    await markRead({ all: true })
  }

  const openItem = async (n: Item) => {
    if (!n.read_at) {
      setItems((prev) => prev.map((x) => (x.id === n.id ? { ...x, read_at: new Date().toISOString() } : x)))
      setUnread((u) => Math.max(0, u - 1))
      markRead({ id: n.id })
    }
    setOpen(false)
    if (n.url) router.push(n.url)
  }

  const pushOff = status.ready && !status.subscribed && status.permission !== 'denied' && (status.supported || status.needsInstall)

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="sm" className="relative h-9 w-9 sm:h-10 sm:w-10" aria-label="Notificações">
          <Bell className="h-4 w-4 sm:h-5 sm:w-5" />
          {unread > 0 && (
            <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-destructive px-1 text-xs font-medium text-destructive-foreground">
              {unread > 9 ? '9+' : unread}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[calc(100vw-1.5rem)] max-w-sm p-0 sm:w-96">
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <div>
            <p className="text-sm font-semibold">Notificações</p>
            <p className="text-xs text-muted-foreground">
              {unread > 0 ? `${unread} não ${unread === 1 ? 'lida' : 'lidas'}` : 'Tudo em dia'}
            </p>
          </div>
          {unread > 0 && (
            <Button variant="ghost" size="sm" className="h-8 gap-1.5 text-xs text-primary" onClick={markAll}>
              <CheckCheck className="h-3.5 w-3.5" />
              Marcar todas como lidas
            </Button>
          )}
        </div>

        <div className="max-h-[60vh] overflow-y-auto">
          {!loaded ? (
            <p className="px-4 py-8 text-center text-sm text-muted-foreground">Carregando…</p>
          ) : items.length === 0 ? (
            <div className="px-4 py-10 text-center">
              <Bell className="mx-auto mb-2 h-8 w-8 text-muted-foreground/40" />
              <p className="text-sm font-medium">Nenhuma notificação ainda</p>
              <p className="mt-1 text-xs text-muted-foreground">Novas tarefas, prazos e respostas de clientes aparecem aqui.</p>
            </div>
          ) : (
            <ul className="divide-y divide-border">
              {items.map((n) => {
                const meta = ICONS[n.type] || { icon: Bell, className: 'bg-secondary text-muted-foreground' }
                const Icon = meta.icon
                return (
                  <li key={n.id}>
                    <button
                      type="button"
                      onClick={() => openItem(n)}
                      className={cn(
                        'flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-secondary/60',
                        !n.read_at && 'bg-primary/5',
                      )}
                    >
                      <span className={cn('mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full', meta.className)}>
                        <Icon className="h-4 w-4" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-start justify-between gap-2">
                          <span className={cn('text-sm', !n.read_at ? 'font-semibold' : 'font-medium')}>{n.title}</span>
                          {!n.read_at && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-primary" aria-label="Não lida" />}
                        </span>
                        {n.body && <span className="mt-0.5 block whitespace-pre-line text-xs text-muted-foreground">{n.body}</span>}
                        <span className="mt-1 block text-[11px] text-muted-foreground/80">
                          {formatDistanceToNowStrict(new Date(n.created_at), { addSuffix: true, locale: ptBR })}
                        </span>
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </div>

        <div className="border-t border-border">
          {pushOff && (
            <Link
              href="/configuracoes"
              onClick={() => setOpen(false)}
              className="flex items-center gap-2 border-b border-border bg-primary/10 px-4 py-2.5 text-xs text-primary hover:bg-primary/15"
            >
              <BellRing className="h-3.5 w-3.5 shrink-0" />
              Receba também no celular: ative as notificações push
            </Link>
          )}
          <div className="flex items-center justify-between px-4 py-2">
            <Link href="/alertas" onClick={() => setOpen(false)} className="text-xs text-muted-foreground hover:text-foreground">
              Ver alertas do sistema
            </Link>
            <Link href="/configuracoes" onClick={() => setOpen(false)} className="text-xs text-muted-foreground hover:text-foreground">
              Configurar
            </Link>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  )
}
