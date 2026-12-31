'use client'

import { Bell, BellOff, CheckCircle2, Share, SquarePlus, Smartphone, Monitor } from 'lucide-react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { usePush } from './use-push'

const WHAT_YOU_GET = [
  'Nova tarefa atribuída a você',
  'Resumo às 7h com as tarefas do dia e as atrasadas',
  'Aviso na hora marcada de cada tarefa',
  'Cliente aprovou ou pediu ajustes em um conteúdo',
]

function Steps({ items }: { items: React.ReactNode[] }) {
  return (
    <ol className="space-y-2 text-sm">
      {items.map((item, i) => (
        <li key={i} className="flex gap-2.5">
          <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/15 text-xs font-semibold text-primary">
            {i + 1}
          </span>
          <span className="text-muted-foreground">{item}</span>
        </li>
      ))}
    </ol>
  )
}

export function NotificationSettings() {
  const { status, busy, error, testResult, enable, disable, sendTest } = usePush()

  const blockedHelp =
    status.platform === 'ios'
      ? 'Ajustes do iPhone → Notificações → Impulsionaí → Permitir notificações.'
      : status.platform === 'android'
        ? 'Toque no cadeado ao lado do endereço do site → Permissões → Notificações → Permitir.'
        : 'Clique no cadeado ao lado do endereço do site → Notificações → Permitir, e recarregue a página.'

  return (
    <Card className="bg-card border-border">
      <CardHeader>
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Bell className="h-5 w-5 text-primary" />
            <CardTitle className="text-lg">Notificações neste aparelho</CardTitle>
          </div>
          {status.ready && status.supported && (
            <Badge
              variant="outline"
              className={
                status.subscribed
                  ? 'bg-success/10 text-success border-success/20'
                  : status.permission === 'denied'
                    ? 'bg-destructive/10 text-destructive border-destructive/20'
                    : ''
              }
            >
              {status.subscribed ? 'Ativadas' : status.permission === 'denied' ? 'Bloqueadas' : 'Desativadas'}
            </Badge>
          )}
        </div>
        <CardDescription>
          Avisos no celular ou computador, mesmo com o site fechado. Tudo também fica salvo no sino do topo.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {!status.ready ? null : status.needsInstall ? (
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-sm font-medium">
              <Smartphone className="h-4 w-4 text-primary" /> No iPhone, instale o app primeiro
            </div>
            <Steps
              items={[
                <>Abra este site no <strong>Safari</strong>.</>,
                <>Toque em <Share className="mx-0.5 inline h-3.5 w-3.5" /> <strong>Compartilhar</strong>.</>,
                <>Escolha <SquarePlus className="mx-0.5 inline h-3.5 w-3.5" /> <strong>Adicionar à Tela de Início</strong>.</>,
                <>Abra o app pelo <strong>ícone novo</strong> e volte em Configurações para ativar.</>,
              ]}
            />
          </div>
        ) : !status.supported ? (
          <p className="text-sm text-muted-foreground">
            Este navegador não suporta notificações push. Use o Chrome, Edge ou Safari atualizados — as notificações continuam
            aparecendo no sino do topo.
          </p>
        ) : (
          <>
            {!status.subscribed && status.permission !== 'denied' && (
              <div className="rounded-lg border border-border bg-secondary/40 p-3">
                <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">Você vai receber</p>
                <ul className="space-y-1.5">
                  {WHAT_YOU_GET.map((t) => (
                    <li key={t} className="flex items-start gap-2 text-sm">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" />
                      {t}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {status.permission === 'denied' && (
              <div className="flex gap-2.5 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm">
                <BellOff className="mt-0.5 h-4 w-4 shrink-0 text-destructive" />
                <div>
                  <p className="font-medium">Notificações bloqueadas neste aparelho</p>
                  <p className="mt-0.5 text-muted-foreground">{blockedHelp}</p>
                </div>
              </div>
            )}

            {status.subscribed && (
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                {status.platform === 'desktop' ? <Monitor className="h-4 w-4" /> : <Smartphone className="h-4 w-4" />}
                Este aparelho está recebendo seus avisos.
              </div>
            )}

            <div className="flex flex-wrap gap-2">
              {status.subscribed ? (
                <>
                  <Button variant="outline" size="sm" onClick={sendTest} disabled={testResult === 'sending'}>
                    {testResult === 'sending' ? 'Enviando…' : 'Enviar teste'}
                  </Button>
                  <Button variant="outline" size="sm" onClick={disable} disabled={busy}>
                    {busy ? 'Desativando…' : 'Desativar neste aparelho'}
                  </Button>
                </>
              ) : (
                <Button size="sm" onClick={enable} disabled={busy || status.permission === 'denied'}>
                  {busy ? 'Ativando…' : 'Ativar notificações'}
                </Button>
              )}
            </div>
            {testResult === 'sent' && (
              <p className="flex items-center gap-1.5 text-sm text-success">
                <CheckCircle2 className="h-4 w-4" /> Teste enviado — a notificação deve aparecer em instantes.
              </p>
            )}
            {error && <p className="text-sm text-destructive">{error}</p>}
          </>
        )}
      </CardContent>
    </Card>
  )
}
