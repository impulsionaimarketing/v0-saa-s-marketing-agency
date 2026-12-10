'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { Check, Download, Loader2 } from 'lucide-react'
import { MediaCarousel } from '@/components/productions/media-carousel'
import { cn } from '@/lib/utils'
import type { LinkProduction } from '@/lib/data/approval'
import { ADJUSTING_STATUS, APPROVED_STATUSES, PENDING_STATUSES } from '@/lib/approval/rules'

// Tela do cliente, usada pelo link gerado na seleção (token) e pelo "Link do
// cliente" (clientId). Uma decisão por conteúdo, salva na hora. Cores da
// Impulsionaí fixas porque a página é pública e não segue o tema do painel.

type Element = { element: string | null; label?: string; decision: 'aprovado' | 'reprovado'; comment?: string }
type Draft = { open: boolean; comment: string; parts: string[] }
type Item = { productionId: string; elements: Element[] }
type Tab = 'pending' | 'approved'

const EMPTY_DRAFT: Draft = { open: false, comment: '', parts: [] }
const APPROVE: Element[] = [{ element: null, decision: 'aprovado' }]

function formatDate(date: string): string {
  if (!date) return 'Data a definir'
  const [y, m, d] = date.slice(0, 10).split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString('pt-BR', { day: 'numeric', month: 'long' })
}

// Conteúdo que voltou para aprovação depois de um ajuste pedido pelo cliente
function wasEdited(p: LinkProduction): boolean {
  return PENDING_STATUSES.includes(p.status) && Boolean(p.adjustment)
}

export function ApprovalClient({
  productions,
  token,
  clientId,
  clientLabel,
}: {
  productions: LinkProduction[]
  token?: string
  clientId?: string
  clientLabel?: string
}) {
  const [items, setItems] = useState(productions)
  const [drafts, setDrafts] = useState<Record<string, Draft>>({})
  const [name, setName] = useState('')
  const [saving, setSaving] = useState<Set<string>>(new Set())
  const [confirming, setConfirming] = useState(false)
  const [finished, setFinished] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState({ approved: 0, changes: 0 })
  const [nameError, setNameError] = useState(false)
  const nameRef = useRef<HTMLInputElement>(null)
  const [light, setLight] = useState(false)

  // A qualidade escolhida também fica guardada no aparelho
  useEffect(() => {
    setLight(window.localStorage.getItem('aprovacao-qualidade') === 'leve')
  }, [])

  const chooseQuality = (value: boolean) => {
    setLight(value)
    window.localStorage.setItem('aprovacao-qualidade', value ? 'leve' : 'alta')
  }

  // Lembra o nome neste aparelho para a próxima visita
  useEffect(() => {
    const saved = window.localStorage.getItem('aprovacao-nome')
    if (saved) setName(saved)
  }, [])

  const pending = items.filter((p) => PENDING_STATUSES.includes(p.status))
  const approved = items.filter((p) => APPROVED_STATUSES.includes(p.status))
  const adjusting = items.filter((p) => p.status === ADJUSTING_STATUS)
  const toReview = [...pending, ...adjusting]
  const [tab, setTab] = useState<Tab>(toReview.length > 0 || approved.length === 0 ? 'pending' : 'approved')
  // "Aprovar todos" não passa por cima de um ajuste que o cliente está escrevendo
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

  // Toda resposta leva o nome de quem respondeu
  const requireName = (): boolean => {
    if (name.trim().length >= 2) return true
    setNameError(true)
    nameRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    nameRef.current?.focus()
    return false
  }

  const send = async (batch: Item[]) => {
    if (!requireName()) return
    window.localStorage.setItem('aprovacao-nome', name.trim())
    const ids = batch.map((item) => item.productionId)
    setError('')
    setSaving((prev) => new Set([...prev, ...ids]))
    try {
      const res = await fetch('/api/approval/respond', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, clientId, clientName: name.trim() || undefined, items: batch }),
      })
      const json = await res.json().catch(() => null)
      if (!res.ok || !Array.isArray(json?.results)) {
        throw new Error(json?.error || 'Não foi possível enviar. Tente de novo.')
      }

      const results = json.results as { productionId: string; status: string | null; saved: boolean }[]
      const saved = results.filter((r) => r.saved)
      if (saved.length > 0) savedNow.current = true
      setDone((prev) => ({
        approved: prev.approved + saved.filter((r) => r.status !== ADJUSTING_STATUS).length,
        changes: prev.changes + saved.filter((r) => r.status === ADJUSTING_STATUS).length,
      }))
      setItems((prev) =>
        prev.map((p) => {
          const result = results.find((r) => r.productionId === p.id)
          if (!result?.status) return p
          const sent = batch.find((item) => item.productionId === p.id)
          const comment = result.saved ? sent?.elements.find((el) => el.comment)?.comment : undefined
          return {
            ...p,
            status: result.status,
            adjustment: comment || p.adjustment,
            approved_by: result.saved && result.status !== ADJUSTING_STATUS ? name.trim() : p.approved_by,
          }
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
            <b className="block text-3xl">{done.approved}</b>
            aprovados
          </div>
          <div className="rounded-2xl border border-neutral-700 p-4 text-sm">
            <b className="block text-3xl">{done.changes}</b>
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
        {approved.length > 0 && (
          <button
            type="button"
            onClick={() => {
              setTab('approved')
              setFinished(false)
            }}
            className="mt-3 w-full max-w-xs rounded-xl bg-[#CC3334] py-3 text-sm font-semibold"
          >
            Baixar os aprovados
          </button>
        )}
      </main>
    )
  }

  const label = clientLabel || items[0]?.client_name
  const list = tab === 'pending' ? toReview : approved

  return (
    <div className="min-h-screen bg-[#F4EFE8] text-[#111]">
      <header className="sticky top-0 z-30 bg-[#111] text-white">
        <div className="mx-auto max-w-[430px] px-5 pt-4">
          <div className="flex justify-between gap-3 text-xs text-neutral-400">
            <span>Impulsionaí Marketing</span>
            <span className="truncate">{label}</span>
          </div>
          <h1 className="mt-2 text-xl font-bold leading-tight">
            {pending.length > 0
              ? `${pending.length} ${pending.length > 1 ? 'conteúdos esperam' : 'conteúdo espera'} sua resposta`
              : 'Tudo respondido'}
          </h1>
          <div className="mt-3 grid grid-cols-2 text-sm font-semibold" role="tablist">
            {(
              [
                ['pending', `Para aprovar (${pending.length})`],
                ['approved', `Aprovados (${approved.length})`],
              ] as const
            ).map(([key, text]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={tab === key}
                onClick={() => {
                  setTab(key)
                  window.scrollTo({ top: 0 })
                }}
                className={cn(
                  'border-b-[3px] pb-2.5',
                  tab === key ? 'border-[#CC3334] text-white' : 'border-transparent text-neutral-400',
                )}
              >
                {text}
              </button>
            ))}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[430px] space-y-4 px-4 py-4">
        {list.length > 0 && (
          <div className="flex items-center justify-end gap-2 text-xs text-neutral-600">
            <span>Qualidade da visualização</span>
            <div className="flex rounded-full bg-white p-0.5 font-semibold">
              {(
                [
                  [false, 'Alta'],
                  [true, 'Leve'],
                ] as const
              ).map(([value, text]) => (
                <button
                  key={text}
                  type="button"
                  aria-pressed={light === value}
                  onClick={() => chooseQuality(value)}
                  className={cn('rounded-full px-3 py-1.5', light === value && 'bg-[#111] text-white')}
                >
                  {text}
                </button>
              ))}
            </div>
          </div>
        )}

        {tab === 'pending' && pending.length > 0 && (
          <div className="rounded-2xl bg-white p-4">
            <label htmlFor="nome-aprovador" className="text-sm font-semibold">
              Quem está aprovando?
            </label>
            <input
              id="nome-aprovador"
              ref={nameRef}
              value={name}
              onChange={(e) => {
                setName(e.target.value)
                setNameError(false)
              }}
              placeholder="Ana Souza"
              maxLength={80}
              autoComplete="name"
              aria-invalid={nameError}
              className={cn(
                'mt-2 w-full rounded-xl border bg-white px-3 py-3 text-base',
                nameError ? 'border-[#CC3334]' : 'border-neutral-300',
              )}
            />
            {nameError ? (
              <p className="mt-1.5 text-sm text-[#CC3334]">Escreva seu nome para responder.</p>
            ) : (
              <p className="mt-1.5 text-xs text-neutral-500">Seu nome fica registrado em cada resposta.</p>
            )}
          </div>
        )}

        {tab === 'pending' && approvable.length > 1 && (
          <button
            type="button"
            onClick={() => requireName() && setConfirming(true)}
            disabled={saving.size > 0}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#CC3334] py-3.5 font-semibold text-white disabled:opacity-60"
          >
            <Check className="h-4 w-4" />
            Aprovar todos ({approvable.length})
          </button>
        )}

        {list.length === 0 && (
          <p className="rounded-2xl bg-white px-6 py-12 text-center text-sm text-neutral-600">
            {tab === 'pending'
              ? 'Nada esperando sua resposta agora.'
              : 'Os conteúdos que você aprovar ficam aqui para baixar.'}
          </p>
        )}

        {list.map((production, index) => (
          <ProductionCard
            key={production.id}
            production={production}
            light={light}
            position={`${index + 1} de ${list.length}`}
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
            <p className="font-bold">Aprovar os {approvable.length} conteúdos que faltam?</p>
            <p className="text-sm text-neutral-600">Aprovação em nome de {name.trim()}.</p>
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
  light,
  position,
  draft,
  saving,
  onDraft,
  onApprove,
  onSendAdjustment,
}: {
  production: LinkProduction
  light: boolean
  position: string
  draft: Draft
  saving: boolean
  onDraft: (patch: Partial<Draft>) => void
  onApprove: () => void
  onSendAdjustment: () => void
}) {
  const [showCaption, setShowCaption] = useState(false)
  const [triedEmpty, setTriedEmpty] = useState(false)
  const [downloading, setDownloading] = useState(false)
  const isVideo = production.type === 'Vídeo'
  const isPending = PENDING_STATUSES.includes(production.status)
  const isApproved = APPROVED_STATUSES.includes(production.status)
  const isAdjusting = production.status === ADJUSTING_STATUS
  const edited = wasEdited(production)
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

  // Baixa cada arquivo; se o servidor de arquivos não deixar, abre em outra aba
  const download = async () => {
    setDownloading(true)
    for (const file of production.files) {
      try {
        const res = await fetch(file.url)
        if (!res.ok) throw new Error(String(res.status))
        const objectUrl = URL.createObjectURL(await res.blob())
        const a = document.createElement('a')
        a.href = objectUrl
        a.download = file.filename || 'arquivo'
        document.body.appendChild(a)
        a.click()
        a.remove()
        URL.revokeObjectURL(objectUrl)
      } catch {
        window.open(file.url, '_blank', 'noopener,noreferrer')
      }
    }
    setDownloading(false)
  }

  return (
    <article
      className={cn(
        'overflow-hidden rounded-2xl border-2 bg-white',
        isApproved ? 'border-[#1F8A4C]' : isAdjusting ? 'border-[#D97A00]' : 'border-transparent',
      )}
    >
      <div className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
        <span className={cn('font-semibold', isApproved && 'text-[#1F8A4C]', isAdjusting && 'text-[#9A5600]')}>
          {isApproved ? '✓ Aprovado' : isAdjusting ? 'Em ajuste pela equipe' : isPending ? position : 'Em produção'}
        </span>
        <span className="text-neutral-600">{formatDate(production.post_date)}</span>
      </div>
      <div className="flex flex-wrap items-center gap-2 px-4 pb-2">
        <p className="text-sm font-semibold">{production.title}</p>
        {edited && (
          <span className="rounded-full bg-[#1F8A4C] px-2.5 py-0.5 text-xs font-semibold text-white">
            Alteração feita
          </span>
        )}
      </div>

      {edited && (
        <p className="mx-4 mb-3 whitespace-pre-wrap rounded-xl bg-[#E8F3EC] p-3 text-sm">
          <b>Você pediu:</b> {production.adjustment}
        </p>
      )}

      <MediaCarousel items={media} light={light} alt={production.title} aspectClassName={isVideo ? 'aspect-[9/16]' : 'aspect-[4/5]'} />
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
        <p className="mx-4 mb-4 whitespace-pre-wrap rounded-xl bg-[#FBF0E0] p-3 text-sm">
          <b>Seu pedido:</b> {production.adjustment}
        </p>
      )}

      {isApproved && (
        <div className="px-4 pb-4 pt-1">
          {production.approved_by && (
            <p className="mb-2 text-sm text-[#1F8A4C]">
              Aprovado por <b>{production.approved_by}</b>
            </p>
          )}
          <button
            type="button"
            onClick={download}
            disabled={downloading || production.files.length === 0}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#111] py-3 text-sm font-semibold text-white disabled:opacity-60"
          >
            {downloading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
            {production.files.length > 1 ? `Baixar ${production.files.length} arquivos` : 'Baixar'}
          </button>
        </div>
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
                        className={cn('rounded-full border border-[#111] px-4 py-1.5 text-sm', on && 'bg-[#111] text-white')}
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
