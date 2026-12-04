'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { Check, Loader2 } from 'lucide-react'
import { MediaCarousel } from '@/components/productions/media-carousel'
import { cn } from '@/lib/utils'
import type { LinkProduction } from '@/lib/data/approval'
import { ADJUSTING_STATUS, APPROVED_STATUSES, PENDING_STATUSES } from '@/lib/approval/rules'

// Tela do cliente: uma decisão por conteúdo, salva na hora. Cores da Impulsionaí
// fixas (tema claro) porque a página é pública e não segue o tema do painel.

type Element = { element: string | null; label?: string; decision: 'aprovado' | 'reprovado'; comment?: string }
type Draft = { open: boolean; comment: string; parts: string[] }
type Item = { productionId: string; elements: Element[] }

const EMPTY_DRAFT: Draft = { open: false, comment: '', parts: [] }
const APPROVE: Element[] = [{ element: null, decision: 'aprovado' }]

function formatDate(date: string): string {
  if (!date) return 'Data a definir'
  const [y, m, d] = date.slice(0, 10).split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString('pt-BR', { day: 'numeric', month: 'long' })
}

export function ApprovalClient({ productions, token }: { productions: LinkProduction[]; token: string }) {
  const [items, setItems] = useState(productions)
  const [drafts, setDrafts] = useState<Record<string, Draft>>({})
  const [name, setName] = useState('')
  const [saving, setSaving] = useState<Set<string>>(new Set())
  const [confirming, setConfirming] = useState(false)
  const [finished, setFinished] = useState(false)
  const [error, setError] = useState('')

  const pending = items.filter((p) => PENDING_STATUSES.includes(p.status))
  const approved = items.filter((p) => APPROVED_STATUSES.includes(p.status))
  const adjusting = items.filter((p) => p.status === ADJUSTING_STATUS)
  const answered = approved.length + adjusting.length
  const total = answered + pending.length
  // "Aprovar todas" não passa por cima de um ajuste que o cliente está escrevendo
  const approvable = pending.filter((p) => !drafts[p.id]?.comment.trim())

  // Mostra a tela final quando uma resposta desta visita zera os pendentes
  // (por efeito, para valer mesmo com vários envios ao mesmo tempo)
  const savedNow = useRef(false)
  useEffect(() => {
    if (savedNow.current && pending.length === 0) {
      savedNow.current = false
      setFinished(true)
      window.scrollTo({ top: 0 })
    }
  }, [pending.length])

  const draftOf = (id: string) => drafts[id] || EMPTY_DRAFT
  const setDraft = (id: string, patch: Partial<Draft>) =>
    setDrafts((prev) => ({ ...prev, [id]: { ...(prev[id] || EMPTY_DRAFT), ...patch } }))

  const send = async (batch: Item[]) => {
    const ids = batch.map((item) => item.productionId)
    setError('')
    setSaving((prev) => new Set([...prev, ...ids]))
    try {
      const res = await fetch('/api/approval/respond', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, clientName: name.trim() || undefined, items: batch }),
      })
      const json = await res.json().catch(() => null)
      if (!res.ok || !Array.isArray(json?.results)) {
        throw new Error(json?.error || 'Não foi possível enviar. Tente de novo.')
      }

      const results = json.results as { productionId: string; status: string | null; saved: boolean }[]
      if (results.some((r) => r.saved)) savedNow.current = true
      setItems((prev) =>
        prev.map((p) => {
          const result = results.find((r) => r.productionId === p.id)
          if (!result?.status) return p
          const sent = batch.find((item) => item.productionId === p.id)
          const comment = result.saved ? sent?.elements.find((el) => el.comment)?.comment : undefined
          return { ...p, status: result.status, adjustment: comment || p.adjustment }
        }),
      )

      const failed = results.filter((r) => !r.saved)
      if (failed.some((r) => r.status && PENDING_STATUSES.includes(r.status))) {
        setError('Algumas respostas não foram salvas. Tente de novo.')
      } else if (failed.length > 0) {
        setError('Um conteúdo já tinha sido respondido ou saiu da aprovação.')
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível enviar. Tente de novo.')
    } finally {
      setSaving((prev) => new Set([...prev].filter((id) => !ids.includes(id))))
    }
  }

  const sendAdjustment = (production: LinkProduction) => {
    const draft = draftOf(production.id)
    const comment = draft.comment.trim()
    if (!comment) {
      setDraft(production.id, { open: true })
      return
    }
    const labels: Record<string, string> = {
      capa: 'Capa',
      midia: production.type === 'Vídeo' ? 'Vídeo' : 'Arte',
      legenda: 'Legenda',
    }
    const parts = draft.parts.length > 0 ? draft.parts : [null]
    send([
      {
        productionId: production.id,
        elements: parts.map((part) => ({
          element: part,
          label: part ? labels[part] : undefined,
          decision: 'reprovado' as const,
          comment,
        })),
      },
    ])
  }

  if (finished) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center bg-[#111] px-8 text-center text-white">
        <div className="flex h-20 w-20 items-center justify-center rounded-full bg-[#CC3334]">
          <Check className="h-10 w-10" />
        </div>
        <h1 className="mt-6 text-2xl font-bold">Tudo respondido 🚀</h1>
        <p className="mt-2 text-sm text-neutral-300">A equipe já recebeu suas respostas.</p>
        <div className="mt-8 grid w-full max-w-xs grid-cols-2 gap-3">
          <div className="rounded-2xl border border-neutral-700 p-4 text-sm">
            <b className="block text-3xl">{approved.length}</b>
            aprovados
          </div>
          <div className="rounded-2xl border border-neutral-700 p-4 text-sm">
            <b className="block text-3xl">{adjusting.length}</b>
            com ajuste
          </div>
        </div>
        <button
          type="button"
          onClick={() => setFinished(false)}
          className="mt-6 w-full max-w-xs rounded-xl border border-neutral-700 py-3 text-sm font-semibold"
        >
          Rever minhas respostas
        </button>
      </main>
    )
  }

  const clientName = items[0]?.client_name

  return (
    <div className="min-h-screen bg-[#F4EFE8] text-[#111]">
      <header className="sticky top-0 z-30 bg-[#111] text-white">
        <div className="mx-auto max-w-[430px] px-5 py-4">
          <div className="flex justify-between gap-3 text-xs text-neutral-400">
            <span>Impulsionaí Marketing</span>
            <span className="truncate">{clientName}</span>
          </div>
          <h1 className="mt-2 text-xl font-bold leading-tight">
            {pending.length > 0 ? 'Seus conteúdos chegaram' : 'Tudo respondido'}
          </h1>
          <div className="mt-3 h-1.5 rounded-full bg-neutral-800">
            <div
              className="h-1.5 rounded-full bg-[#CC3334] transition-all"
              style={{ width: total ? `${(answered / total) * 100}%` : '0%' }}
            />
          </div>
          <p className="mt-1.5 text-xs text-neutral-400">
            {answered} de {total} respondidos
          </p>
        </div>
      </header>

      <main className="mx-auto max-w-[430px] space-y-4 px-4 py-4">
        {pending.length > 0 && (
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Seu nome (opcional)"
            maxLength={80}
            className="w-full rounded-xl border border-neutral-300 bg-white px-3 py-3 text-base"
          />
        )}

        {approvable.length > 1 && (
          <button
            type="button"
            onClick={() => setConfirming(true)}
            disabled={saving.size > 0}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#CC3334] py-3.5 font-semibold text-white disabled:opacity-60"
          >
            <Check className="h-4 w-4" />
            Aprovar todos ({approvable.length})
          </button>
        )}

        {items.map((production, index) => (
          <ProductionCard
            key={production.id}
            production={production}
            position={`${index + 1} de ${items.length}`}
            draft={draftOf(production.id)}
            saving={saving.has(production.id)}
            onDraft={(patch) => setDraft(production.id, patch)}
            onApprove={() => send([{ productionId: production.id, elements: APPROVE }])}
            onSendAdjustment={() => sendAdjustment(production)}
          />
        ))}
      </main>

      {error && (
        <div role="alert" className="fixed inset-x-0 bottom-0 z-40 p-4">
          <button
            type="button"
            onClick={() => setError('')}
            className="mx-auto block w-full max-w-[430px] rounded-xl bg-[#5A1A1F] px-4 py-3 text-sm text-white"
          >
            {error}
          </button>
        </div>
      )}

      {confirming && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60">
          <div className="w-full max-w-[430px] space-y-3 rounded-t-3xl bg-white p-6">
            <p className="font-bold">
              Aprovar os {approvable.length} conteúdos que faltam?
            </p>
            {pending.length > approvable.length && (
              <p className="text-sm text-neutral-600">Os ajustes que você está escrevendo ficam de fora.</p>
            )}
            <button
              type="button"
              onClick={() => {
                setConfirming(false)
                send(approvable.map((p) => ({ productionId: p.id, elements: APPROVE })))
              }}
              className="w-full rounded-xl bg-[#CC3334] py-3 font-semibold text-white"
            >
              Sim, aprovar
            </button>
            <button
              type="button"
              onClick={() => setConfirming(false)}
              className="w-full rounded-xl border border-[#111] py-3 font-semibold"
            >
              Voltar
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

function ProductionCard({
  production,
  position,
  draft,
  saving,
  onDraft,
  onApprove,
  onSendAdjustment,
}: {
  production: LinkProduction
  position: string
  draft: Draft
  saving: boolean
  onDraft: (patch: Partial<Draft>) => void
  onApprove: () => void
  onSendAdjustment: () => void
}) {
  const [showCaption, setShowCaption] = useState(false)
  const [triedEmpty, setTriedEmpty] = useState(false)
  const isVideo = production.type === 'Vídeo'
  const isPending = PENDING_STATUSES.includes(production.status)
  const isApproved = APPROVED_STATUSES.includes(production.status)
  const isAdjusting = production.status === ADJUSTING_STATUS
  const hasCover = isVideo && Boolean(production.cover_url)

  // Memorizado: o carrossel volta ao primeiro item quando a lista muda
  const media = useMemo(
    () => [
      ...(isVideo && production.cover_url ? [{ url: production.cover_url, file_type: 'image/jpeg' }] : []),
      ...production.files,
    ],
    [isVideo, production.cover_url, production.files],
  )

  const parts = [
    ...(hasCover ? [{ key: 'capa', label: 'Capa' }] : []),
    { key: 'midia', label: isVideo ? 'Vídeo' : 'Arte' },
    ...(production.caption.trim() ? [{ key: 'legenda', label: 'Legenda' }] : []),
  ]

  return (
    <article
      className={cn(
        'overflow-hidden rounded-2xl border-2 bg-white',
        isApproved ? 'border-[#1F8A4C]' : isAdjusting ? 'border-[#D97A00]' : 'border-transparent',
      )}
    >
      <div className="flex justify-between gap-3 px-4 py-3 text-sm">
        <span className={cn('font-semibold', isApproved && 'text-[#1F8A4C]', isAdjusting && 'text-[#9A5600]')}>
          {isApproved ? '✓ Aprovado' : isAdjusting ? 'Ajuste pedido' : isPending ? position : 'Em produção'}
        </span>
        <span className="text-neutral-600">{formatDate(production.post_date)}</span>
      </div>
      <p className="px-4 pb-2 text-sm font-semibold">{production.title}</p>

      <MediaCarousel items={media} alt={production.title} aspectClassName={isVideo ? 'aspect-[9/16]' : 'aspect-[4/5]'} />
      {media.length > 1 && (
        <p className="pt-2 text-center text-xs text-neutral-500">
          {hasCover ? 'Capa primeiro. Arraste para ver o vídeo' : 'Arraste para o lado para ver as outras'}
        </p>
      )}

      {production.caption.trim() && (
        <div className="px-4 py-3 text-sm leading-relaxed text-neutral-700">
          <p className={cn('whitespace-pre-wrap', !showCaption && 'line-clamp-2')}>{production.caption}</p>
          <button type="button" onClick={() => setShowCaption((v) => !v)} className="mt-1 font-semibold text-[#CC3334]">
            {showCaption ? 'ocultar' : 'ver legenda'}
          </button>
        </div>
      )}

      {isAdjusting && production.adjustment && (
        <p className="mx-4 mb-4 whitespace-pre-wrap rounded-xl bg-[#FBF0E0] p-3 text-sm">{production.adjustment}</p>
      )}

      {isPending && (
        <div className="px-4 pb-4 pt-1">
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => onDraft({ open: !draft.open })}
              disabled={saving}
              aria-expanded={draft.open}
              className={cn(
                'rounded-xl border border-[#111] py-3 text-sm font-semibold disabled:opacity-60',
                draft.open && 'bg-[#D97A00] text-[#111]',
              )}
            >
              Pedir ajuste
            </button>
            <button
              type="button"
              onClick={onApprove}
              disabled={saving}
              className="flex items-center justify-center gap-2 rounded-xl bg-[#111] py-3 text-sm font-semibold text-white disabled:opacity-60"
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
              Aprovar
            </button>
          </div>

          {draft.open && (
            <div className="mt-3 space-y-2">
              {parts.length > 1 && (
                <div className="flex flex-wrap gap-2">
                  {parts.map((part) => {
                    const on = draft.parts.includes(part.key)
                    return (
                      <button
                        key={part.key}
                        type="button"
                        aria-pressed={on}
                        onClick={() =>
                          onDraft({
                            parts: on ? draft.parts.filter((k) => k !== part.key) : [...draft.parts, part.key],
                          })
                        }
                        className={cn(
                          'rounded-full border border-[#111] px-4 py-1.5 text-sm',
                          on && 'bg-[#111] text-white',
                        )}
                      >
                        {part.label}
                      </button>
                    )
                  })}
                </div>
              )}
              <textarea
                value={draft.comment}
                onChange={(e) => {
                  setTriedEmpty(false)
                  onDraft({ comment: e.target.value })
                }}
                placeholder="O que você quer mudar?"
                maxLength={2000}
                className="min-h-[88px] w-full rounded-xl border border-neutral-300 bg-white p-3 text-base"
              />
              {triedEmpty && <p className="text-sm text-[#CC3334]">Escreva o que precisa mudar.</p>}
              <button
                type="button"
                disabled={saving}
                onClick={() => (draft.comment.trim() ? onSendAdjustment() : setTriedEmpty(true))}
                className="w-full rounded-xl bg-[#111] py-3 text-sm font-semibold text-white disabled:opacity-60"
              >
                Enviar ajuste
              </button>
            </div>
          )}
        </div>
      )}
    </article>
  )
}
