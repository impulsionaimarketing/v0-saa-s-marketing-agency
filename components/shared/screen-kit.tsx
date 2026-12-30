'use client'

// Peças visuais comuns às telas do painel: pílulas de filtro, faixa de números,
// etiquetas de situação e quadro que desliza por etapa no celular.

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { cn } from '@/lib/utils'

export type Tone = 'danger' | 'warning' | 'success' | 'neutral'

const TAG_TONE: Record<Tone, string> = {
  danger: 'bg-destructive/10 text-destructive',
  warning: 'bg-warning/15 text-warning',
  success: 'bg-success/15 text-success',
  neutral: 'bg-secondary text-muted-foreground',
}

const VALUE_TONE: Record<Tone, string> = {
  danger: 'text-destructive',
  warning: 'text-warning',
  success: 'text-success',
  neutral: '',
}

export function StatusTag({ tone = 'neutral', className, children }: { tone?: Tone; className?: string; children: ReactNode }) {
  return (
    <span className={cn('inline-flex shrink-0 items-center whitespace-nowrap rounded-md px-2 py-0.5 text-xs font-semibold', TAG_TONE[tone], className)}>
      {children}
    </span>
  )
}

/** Linha de filtros que desliza para o lado em vez de empilhar */
export function PillRow({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn('scrollbar-hide -mx-3 flex items-center gap-2 overflow-x-auto px-3 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0', className)}>
      {children}
    </div>
  )
}

interface FilterPillProps {
  label: string
  value: string
  onChange: (value: string) => void
  /** Valor que significa "sem filtro" */
  allValue?: string
  options: { value: string; label: string }[]
}

export function FilterPill({ label, value, onChange, allValue = 'all', options }: FilterPillProps) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger
        aria-label={label}
        className={cn(
          'w-auto max-w-[15rem] shrink-0 gap-1.5 rounded-xl border-transparent bg-secondary px-3 font-medium shadow-none dark:bg-secondary',
          value !== allValue && 'bg-foreground text-background dark:bg-foreground [&_svg]:!text-background',
        )}
      >
        <SelectValue placeholder={label} />
      </SelectTrigger>
      <SelectContent>
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

/** Alternador de visão (Mês/Semana, Tabela/Quadrados...) */
export function Segmented<T extends string>({ value, onChange, options, label, className }: {
  value: T
  onChange: (value: T) => void
  options: { value: T; label: string }[]
  label: string
  className?: string
}) {
  return (
    <div role="group" aria-label={label} className={cn('flex rounded-xl bg-secondary p-1', className)}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={value === option.value}
          onClick={() => onChange(option.value)}
          className={cn(
            'h-10 flex-1 whitespace-nowrap rounded-lg px-3 text-sm font-semibold transition-colors sm:h-8 sm:flex-none sm:px-4',
            value === option.value ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground',
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}

export interface SummaryItem {
  label: string
  value: ReactNode
  hint?: string
  tone?: Tone
  active?: boolean
  onClick?: () => void
}

const SUMMARY_COLS = { 3: 'grid-cols-3', 4: 'grid-cols-2 lg:grid-cols-4' } as const

/** Números da tela numa faixa só, no lugar de um cartão grande por número */
export function SummaryStrip({ items, columns }: { items: SummaryItem[]; columns: 3 | 4 }) {
  return (
    <div className={cn('grid gap-px overflow-hidden rounded-2xl bg-border', SUMMARY_COLS[columns])}>
      {items.map((item) => {
        const body = (
          <>
            <span className={cn('block font-display text-xl font-bold leading-tight tracking-tight sm:text-2xl', VALUE_TONE[item.tone || 'neutral'])}>
              {item.value}
            </span>
            <span className="mt-0.5 block text-[13px] leading-tight text-muted-foreground">{item.label}</span>
            {item.hint && <span className="mt-0.5 block text-xs leading-tight text-muted-foreground">{item.hint}</span>}
          </>
        )
        const base = 'min-w-0 bg-secondary px-3 py-3 text-left sm:px-4'
        return item.onClick ? (
          <button
            key={item.label}
            type="button"
            aria-pressed={item.active}
            onClick={item.onClick}
            className={cn(base, 'transition-colors hover:bg-accent', item.active && 'bg-accent shadow-[inset_0_-3px_0_var(--foreground)]')}
          >
            {body}
          </button>
        ) : (
          <div key={item.label} className={base}>{body}</div>
        )
      })}
    </div>
  )
}

export function SectionTitle({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <h2 className="text-base font-bold">{children}</h2>
      {aside && <span className="text-sm text-muted-foreground">{aside}</span>}
    </div>
  )
}

// ─── Quadro por etapas ───────────────────────────────────────────────────────

/** No celular o quadro para em uma coluna por vez; as etiquetas de cima acompanham. */
export function useSnapBoard() {
  const boardRef = useRef<HTMLDivElement>(null)
  const [active, setActive] = useState(0)

  const onScroll = useCallback(() => {
    const board = boardRef.current
    if (!board || board.children.length < 2) return
    const first = board.children[0] as HTMLElement
    const step = (board.children[1] as HTMLElement).offsetLeft - first.offsetLeft
    if (!step) return
    const atEnd = board.scrollLeft + board.clientWidth >= board.scrollWidth - 4
    setActive(atEnd && board.scrollLeft > 0 ? board.children.length - 1 : Math.round(board.scrollLeft / step))
  }, [])

  const goTo = useCallback((index: number, smooth = true) => {
    const board = boardRef.current
    const target = board?.children[index] as HTMLElement | undefined
    if (!board || !target) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    board.scrollTo({
      left: target.offsetLeft - (board.children[0] as HTMLElement).offsetLeft,
      behavior: smooth && !reduce ? 'smooth' : 'instant',
    })
    setActive(index)
  }, [])

  return { boardRef, active, goTo, onScroll }
}

export const BOARD_CLASS =
  'scrollbar-hide -mx-3 flex snap-x snap-mandatory scroll-px-3 items-start gap-3 overflow-x-auto px-3 pb-2 sm:mx-0 sm:snap-none sm:gap-4 sm:px-0 sm:pb-4 sm:[scrollbar-width:auto]'

export const COLUMN_CLASS = 'w-[88%] shrink-0 snap-start rounded-2xl bg-secondary/60 p-2.5 sm:w-72'

export function BoardChips({ items, active, onSelect }: {
  items: { id: string; label: string; count: number }[]
  active: number
  onSelect: (index: number) => void
}) {
  const rowRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const row = rowRef.current
    const chip = row?.children[active] as HTMLElement | undefined
    if (row && chip) row.scrollTo({ left: chip.offsetLeft - row.offsetLeft - 48, behavior: 'smooth' })
  }, [active])

  return (
    <div ref={rowRef} className="scrollbar-hide -mx-3 flex gap-2 overflow-x-auto px-3 sm:hidden">
      {items.map((item, index) => (
        <button
          key={item.id}
          type="button"
          aria-pressed={index === active}
          onClick={() => onSelect(index)}
          className={cn(
            'h-11 shrink-0 whitespace-nowrap rounded-full border px-4 text-sm font-semibold transition-colors',
            index === active ? 'border-foreground bg-foreground text-background' : 'border-border text-muted-foreground',
          )}
        >
          {item.label} {item.count}
        </button>
      ))}
    </div>
  )
}
