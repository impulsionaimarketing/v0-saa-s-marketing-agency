'use client'

import { useEffect } from 'react'
import { usePathname } from 'next/navigation'
import { Pause, Timer } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { usePomodoro } from '@/lib/hooks/use-pomodoro'
import { PHASE_LABEL, enterFullscreen, formatClock } from '@/lib/pomodoro'
import { cn } from '@/lib/utils'

let lastPath = '/'

/** Onde a pessoa estava antes de abrir o relógio pelo menu */
export function pathBeforePomodoro() {
  return lastPath
}

interface PomodoroButtonProps {
  /** Ao lado do ícone da IA: flutuante no computador, no topo no celular */
  placement: 'floating' | 'topbar'
  onOpen: () => void
}

/** Abre o relógio; com ele em uso, mostra o tempo que falta no lugar do ícone */
export function PomodoroButton({ placement, onOpen }: PomodoroButtonProps) {
  const pathname = usePathname()
  const { active, status, phase, remaining } = usePomodoro()

  useEffect(() => {
    lastPath = pathname
  }, [pathname])

  const label = active ? `Abrir Pomodoro: ${PHASE_LABEL[phase.kind]}${status === 'paused' ? ', pausado' : ''}` : 'Pomodoro'
  return (
    <Button
      variant="ghost"
      size="icon"
      aria-label={label}
      title={label}
      data-pomodoro={active ? '' : undefined}
      onClick={() => {
        enterFullscreen()
        onOpen()
      }}
      className={cn(
        'h-10 gap-1.5 font-semibold tabular-nums',
        placement === 'floating'
          ? 'fixed bottom-6 right-18 z-40 hidden rounded-full border border-white/15 bg-black text-white shadow-lg transition-all hover:scale-105 hover:bg-black hover:text-white hover:shadow-xl lg:inline-flex dark:hover:bg-black'
          : 'lg:hidden',
        active ? (placement === 'floating' ? 'w-auto px-3.5' : 'w-auto px-2') : 'w-10',
      )}
    >
      {active ? (
        <>
          {status === 'paused' ? (
            <Pause className="size-3 opacity-70" />
          ) : (
            <span className={cn('h-2 w-2 rounded-full', phase.kind === 'work' ? 'bg-brand' : 'bg-current opacity-60')} />
          )}
          {formatClock(remaining)}
        </>
      ) : (
        <Timer className="size-5" />
      )}
    </Button>
  )
}
