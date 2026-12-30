'use client'

// Calendário de celular: o mês mostra só o número e pontos, e o dia tocado abre a lista embaixo.

import type { ReactNode } from 'react'
import { format, isSameDay, isSameMonth, isToday } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { SectionTitle } from '@/components/shared/screen-kit'
import { cn } from '@/lib/utils'

const WEEKDAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']

export function dayTitle(day: Date) {
  const text = format(day, "EEEE, d 'de' MMMM", { locale: ptBR })
  return isToday(day) ? `Hoje, ${format(day, "d 'de' MMMM", { locale: ptBR })}` : text.charAt(0).toUpperCase() + text.slice(1)
}

interface MonthAgendaProps {
  days: Date[]
  month: Date
  selected: Date
  onSelect: (day: Date) => void
  countFor: (day: Date) => number
  children: ReactNode
}

export function MonthAgenda({ days, month, selected, onSelect, countFor, children }: MonthAgendaProps) {
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-7 gap-y-1 text-center">
        {WEEKDAYS.map((name) => (
          <span key={name} className="pb-1 text-xs text-muted-foreground">{name}</span>
        ))}
        {days.map((day) => {
          const count = countFor(day)
          const isSelected = isSameDay(day, selected)
          return (
            <button
              key={day.toISOString()}
              type="button"
              aria-pressed={isSelected}
              aria-label={`${dayTitle(day)}, ${count} ${count === 1 ? 'item' : 'itens'}`}
              onClick={() => onSelect(day)}
              className={cn(
                'flex h-12 flex-col items-center justify-center gap-1 rounded-xl text-sm font-medium',
                !isSameMonth(day, month) && 'text-muted-foreground/60',
                isToday(day) && !isSelected && 'font-bold text-brand',
                isSelected && 'bg-foreground font-bold text-background',
              )}
            >
              {format(day, 'd')}
              <span className="flex h-1 gap-0.5">
                {Array.from({ length: Math.min(count, 3) }, (_, i) => (
                  <span key={i} className={cn('h-1 w-1 rounded-full', isSelected ? 'bg-background' : 'bg-brand')} />
                ))}
              </span>
            </button>
          )
        })}
      </div>
      <section>
        <SectionTitle aside={countFor(selected) || undefined}>{dayTitle(selected)}</SectionTitle>
        {children}
      </section>
    </div>
  )
}
