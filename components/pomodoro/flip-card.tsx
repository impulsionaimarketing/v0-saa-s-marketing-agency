'use client'

import { useState } from 'react'
import { cn } from '@/lib/utils'

function Face({ value, half, className }: { value: string; half: 'top' | 'bottom'; className?: string }) {
  return (
    <span
      className={cn(
        'absolute inset-0 grid place-items-center rounded-[calc(var(--card)*0.045)] bg-[#141314]',
        half === 'top' ? '[clip-path:inset(0_0_50%_0)]' : '[clip-path:inset(50%_0_0_0)]',
        className,
      )}
    >
      <span
        className={cn(
          value.length > 2 ? 'text-[calc(var(--card)*0.55)]' : 'text-[calc(var(--card)*0.82)]',
          'relative -top-[0.026em] font-flip font-bold leading-none tracking-[-0.02em] tabular-nums',
        )}
      >
        {value}
      </span>
    </span>
  )
}

/** Placa que vira a cada troca de número. O tamanho vem de --card, definido por quem usa. */
export function FlipCard({ value }: { value: string }) {
  const [shown, setShown] = useState({ current: value, previous: value })
  if (shown.current !== value) setShown({ current: value, previous: shown.current })

  const { current, previous } = shown
  return (
    <span className="relative block h-[calc(var(--card)*1.1)] w-[var(--card)] [perspective:calc(var(--card)*8)]">
      <Face value={current} half="top" />
      <Face value={previous} half="bottom" />
      {previous !== current && (
        <span key={current} className="contents">
          <Face value={previous} half="top" className="animate-flip-top motion-reduce:hidden" />
          <Face value={current} half="bottom" className="animate-flip-bottom motion-reduce:animate-none" />
        </span>
      )}
      <span className="absolute inset-x-0 top-1/2 h-[max(2px,calc(var(--card)*0.013))] -translate-y-1/2 bg-black" />
    </span>
  )
}
