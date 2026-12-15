'use client'

import { useEffect, useMemo, useState } from 'react'
import { Check, ChevronDown, Copy, MessageCircle, RotateCcw } from 'lucide-react'
import { Checkbox } from '@/components/ui/checkbox'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import type { ClientReport } from '@/lib/data/client-reports'
import { buildGroups } from '@/lib/reports/visibility'
import { glossaryFor } from '@/lib/reports/glossary'
import { buildWhatsAppText } from '@/lib/reports/whatsapp-text'

// Painel "Texto para o WhatsApp": a pessoa marca o que quer mandar e o texto sai pronto,
// com a explicação de cada dado. A seleção é só deste texto (não muda o relatório do cliente).

export function ReportWhatsApp({ report }: { report: ClientReport }) {
  const snapshot = report.snapshot
  const [open, setOpen] = useState(true)
  const [hidden, setHidden] = useState<Set<string>>(new Set(snapshot.hidden || []))
  const [explain, setExplain] = useState(true)
  const [compare, setCompare] = useState(true)
  const [withLink, setWithLink] = useState(true)
  const [origin, setOrigin] = useState('')
  const [edited, setEdited] = useState<string | null>(null) // texto que a pessoa mexeu na mão
  const [copied, setCopied] = useState(false)

  useEffect(() => setOrigin(window.location.origin), [])

  // "Separado por plataforma" é uma tabela inteira: não vira texto
  const groups = useMemo(
    () =>
      buildGroups(snapshot)
        .map((g) => ({ ...g, items: g.items.filter((i) => i.key !== 's:platforms') }))
        .filter((g) => g.items.length > 0),
    [snapshot],
  )
  const allKeys = groups.flatMap((g) => g.items.map((i) => i.key))
  const shown = allKeys.filter((k) => !hidden.has(k)).length

  const generated = useMemo(
    () =>
      buildWhatsAppText(snapshot, {
        hidden,
        explain,
        compare,
        link: withLink && origin ? `${origin}/relatorio/${report.token}` : undefined,
      }),
    [snapshot, hidden, explain, compare, withLink, origin, report.token],
  )
  const text = edited ?? generated

  // Mudou a seleção ou as opções: o texto volta a ser gerado
  const change = (fn: () => void) => {
    setEdited(null)
    fn()
  }
  const toggle = (key: string) =>
    change(() =>
      setHidden((prev) => {
        const next = new Set(prev)
        if (next.has(key)) next.delete(key)
        else next.add(key)
        return next
      }),
    )

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      window.prompt('Copie o texto:', text)
    }
  }

  const openWhatsApp = () => window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank')

  return (
    <div className="rounded-lg border border-border bg-card">
      <button type="button" onClick={() => setOpen((v) => !v)} className="flex w-full items-center gap-2 p-3 text-left">
        <MessageCircle className="h-4 w-4 text-primary" />
        <span className="text-sm font-medium">Texto para o WhatsApp</span>
        <span className="text-xs text-muted-foreground">{shown} de {allKeys.length} itens</span>
        <ChevronDown className={`ml-auto h-4 w-4 text-muted-foreground transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div className="space-y-4 border-t border-border p-3">
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={() => change(() => setHidden(new Set()))}>Marcar tudo</Button>
            <Button variant="outline" size="sm" onClick={() => change(() => setHidden(new Set(allKeys)))}>Desmarcar tudo</Button>
          </div>

          {groups.map((g) => (
            <div key={g.title}>
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{g.title}</p>
              <div className="grid gap-2 sm:grid-cols-2">
                {g.items.map((i) => (
                  <label key={i.key} className="flex cursor-pointer items-start gap-2 text-sm">
                    <Checkbox className="mt-0.5" checked={!hidden.has(i.key)} onCheckedChange={() => toggle(i.key)} />
                    <span>
                      {i.label}
                      {glossaryFor(i.key, snapshot.result_label) && (
                        <span className="block text-xs text-muted-foreground">
                          {glossaryFor(i.key, snapshot.result_label)!.help}
                        </span>
                      )}
                    </span>
                  </label>
                ))}
              </div>
            </div>
          ))}

          <div className="flex flex-wrap gap-x-5 gap-y-2 rounded-md border border-border bg-secondary/50 p-3">
            <label className="flex cursor-pointer items-center gap-2 text-sm">
              <Checkbox checked={explain} onCheckedChange={(v) => change(() => setExplain(v === true))} />
              Explicar cada dado
            </label>
            <label className="flex cursor-pointer items-center gap-2 text-sm">
              <Checkbox checked={compare} onCheckedChange={(v) => change(() => setCompare(v === true))} />
              Comparar com o período anterior
            </label>
            <label className="flex cursor-pointer items-center gap-2 text-sm">
              <Checkbox checked={withLink} onCheckedChange={(v) => change(() => setWithLink(v === true))} />
              Incluir link do relatório
            </label>
          </div>

          <div className="grid gap-2">
            <Textarea
              rows={Math.min(24, Math.max(8, text.split('\n').length + 1))}
              value={text}
              onChange={(e) => setEdited(e.target.value)}
              className="bg-secondary border-border font-mono text-sm"
              aria-label="Texto para enviar no WhatsApp"
            />
            <p className="text-xs text-muted-foreground">
              Você pode ajustar o texto antes de copiar. Se marcar ou desmarcar algo acima, ele é refeito.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button size="sm" className="gap-2" onClick={copy}>
              {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              {copied ? 'Copiado' : 'Copiar texto'}
            </Button>
            <Button variant="outline" size="sm" className="gap-2" onClick={openWhatsApp}>
              <MessageCircle className="h-4 w-4" /> Abrir no WhatsApp
            </Button>
            {edited !== null && (
              <Button variant="ghost" size="sm" className="gap-2" onClick={() => setEdited(null)}>
                <RotateCcw className="h-4 w-4" /> Refazer texto
              </Button>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
