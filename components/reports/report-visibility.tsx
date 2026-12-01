'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { ChevronDown, Loader2 } from 'lucide-react'
import { Checkbox } from '@/components/ui/checkbox'
import { Button } from '@/components/ui/button'
import { setReportHidden, type ClientReport } from '@/lib/data/client-reports'
import { buildGroups } from '@/lib/reports/visibility'

// Painel "O que o cliente vai ver": cada métrica e seção do relatório tem um checkbox.
// O que fica desmarcado some do relatório (preview abaixo, link e PDF do cliente).

export function ReportVisibility({ report }: { report: ClientReport }) {
  const router = useRouter()
  const [open, setOpen] = useState(true)
  const [hidden, setHidden] = useState<Set<string>>(new Set(report.snapshot.hidden || []))
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  const locked = report.status !== 'rascunho'
  const groups = buildGroups(report.snapshot)
  const allKeys = groups.flatMap((g) => g.items.map((i) => i.key))

  const save = (next: Set<string>) => {
    const previous = hidden
    setHidden(next)
    setError(null)
    startTransition(async () => {
      try {
        await setReportHidden(report.id, Array.from(next))
        router.refresh()
      } catch (e) {
        setHidden(previous)
        setError(e instanceof Error ? e.message : 'Não consegui salvar')
      }
    })
  }

  const toggle = (key: string) => {
    const next = new Set(hidden)
    if (next.has(key)) next.delete(key)
    else next.add(key)
    save(next)
  }

  const shown = allKeys.filter((k) => !hidden.has(k)).length

  return (
    <div className="rounded-lg border border-border bg-card">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center gap-2 p-3 text-left"
      >
        <span className="text-sm font-medium">O que o cliente vai ver</span>
        <span className="text-xs text-muted-foreground">
          {shown} de {allKeys.length} itens
        </span>
        {isPending && <Loader2 className="h-3.5 w-3.5 animate-spin text-muted-foreground" />}
        <ChevronDown className={`ml-auto h-4 w-4 text-muted-foreground transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div className="space-y-4 border-t border-border p-3">
          {report.snapshot.instagram_note && !(report.snapshot.instagram || []).length && (
            <div className="rounded-md border border-warning/30 bg-warning/10 p-3 text-sm">
              <p className="font-medium">Os seguidores do Instagram não entraram neste relatório.</p>
              <p className="mt-1 text-muted-foreground">{report.snapshot.instagram_note}</p>
              <p className="mt-1 text-xs text-muted-foreground">Esse aviso é só para a equipe: o cliente não vê.</p>
            </div>
          )}
          {locked ? (
            <p className="text-xs text-muted-foreground">
              Este relatório já foi enviado: o que o cliente vê não pode mais ser alterado.
            </p>
          ) : (
            <div className="flex gap-2">
              <Button variant="outline" size="sm" disabled={isPending} onClick={() => save(new Set())}>
                Marcar tudo
              </Button>
              <Button variant="outline" size="sm" disabled={isPending} onClick={() => save(new Set(allKeys))}>
                Desmarcar tudo
              </Button>
            </div>
          )}

          {groups.map((g) => (
            <div key={g.title}>
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{g.title}</p>
              <div className="grid gap-2 sm:grid-cols-2">
                {g.items.map((i) => (
                  <label key={i.key} className="flex cursor-pointer items-center gap-2 text-sm">
                    <Checkbox
                      checked={!hidden.has(i.key)}
                      disabled={locked || isPending}
                      onCheckedChange={() => toggle(i.key)}
                    />
                    {i.label}
                  </label>
                ))}
              </div>
            </div>
          ))}

          {error && <p className="text-sm text-destructive">{error}</p>}
        </div>
      )}
    </div>
  )
}
