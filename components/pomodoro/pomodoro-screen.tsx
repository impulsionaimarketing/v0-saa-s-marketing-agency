'use client'

import { useEffect, useRef, useState, type ComponentProps } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { Minus, Pause, Play, Plus, RotateCcw, SkipForward, Volume2, VolumeX, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { usePomodoro } from '@/lib/hooks/use-pomodoro'
import {
  LIMITS,
  PHASE_LABEL,
  clampSetting,
  exitFullscreen,
  formatClock,
  pause,
  reset,
  setConfig,
  skip,
  start,
  totalMs,
} from '@/lib/pomodoro'
import { cn } from '@/lib/utils'
import { FlipCard } from './flip-card'

const HIDE_AFTER = 3000

function formatDuration(ms: number) {
  const minutes = Math.round(ms / 60_000)
  const hours = Math.floor(minutes / 60)
  if (hours === 0) return `${minutes} min`
  return minutes % 60 === 0 ? `${hours} h` : `${hours} h ${minutes % 60} min`
}

function formatHour(time: number) {
  return new Date(time).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
}

/** Mantém a tela acesa enquanto o relógio anda: com a tela apagada o celular não toca o aviso */
function useScreenAwake(active: boolean) {
  useEffect(() => {
    if (!active || !('wakeLock' in navigator)) return
    let lock: WakeLockSentinel | null = null
    let ended = false
    const request = async () => {
      if (document.visibilityState !== 'visible') return
      try {
        const next = await navigator.wakeLock.request('screen')
        if (ended) void next.release()
        else lock = next
      } catch {
        // bateria fraca ou aparelho sem suporte: segue sem segurar a tela
      }
    }
    void request()
    document.addEventListener('visibilitychange', request)
    return () => {
      ended = true
      document.removeEventListener('visibilitychange', request)
      void lock?.release()
    }
  }, [active])
}

/** Fica verdadeiro depois de alguns segundos sem mexer no mouse, na tela ou no teclado */
function useResting(enabled: boolean) {
  const [resting, setResting] = useState(false)
  useEffect(() => {
    if (!enabled) return
    let timer: ReturnType<typeof setTimeout>
    const wake = () => {
      setResting(false)
      clearTimeout(timer)
      timer = setTimeout(() => setResting(true), HIDE_AFTER)
    }
    const onMove = (event: PointerEvent) => {
      if (event.movementX || event.movementY) wake()
    }
    wake()
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerdown', wake)
    window.addEventListener('keydown', wake)
    return () => {
      clearTimeout(timer)
      setResting(false)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerdown', wake)
      window.removeEventListener('keydown', wake)
    }
  }, [enabled])
  return resting
}

function IconButton({ label, className, ...props }: { label: string } & ComponentProps<typeof Button>) {
  return (
    <Button
      variant="ghost"
      size="icon"
      aria-label={label}
      title={label}
      className={cn('size-12 rounded-full text-white/70 hover:bg-white/10 hover:text-white dark:hover:bg-white/10', className)}
      {...props}
    />
  )
}

function Setting({ setting, label, value }: { setting: keyof typeof LIMITS; label: string; value: number }) {
  const { min, max, step } = LIMITS[setting]
  const [draft, setDraft] = useState<string | null>(null)

  const change = (next: number) => setConfig({ [setting]: clampSetting(setting, next) })
  const commitDraft = () => {
    if (draft) change(Number(draft))
    setDraft(null)
  }

  return (
    <div className="flex flex-col items-center">
      <span className="text-[13px] leading-none text-white/60">{label}</span>
      <div className="flex items-center">
        <IconButton
          label={`Diminuir ${label.toLowerCase()}`}
          className="size-10 max-[350px]:size-8"
          disabled={value <= min}
          onClick={() => change((Math.ceil(value / step) - 1) * step)}
        >
          <Minus className="h-4 w-4" />
        </IconButton>
        <input
          inputMode="numeric"
          aria-label={label}
          value={draft ?? value}
          onChange={(event) => setDraft(event.target.value.replace(/\D/g, '').slice(0, 3))}
          onFocus={(event) => event.target.select()}
          onBlur={commitDraft}
          onKeyDown={(event) => event.key === 'Enter' && event.currentTarget.blur()}
          className="h-10 w-8 rounded-md bg-transparent text-center text-base font-semibold tabular-nums text-white outline-none focus:bg-white/10"
        />
        <IconButton
          label={`Aumentar ${label.toLowerCase()}`}
          className="size-10 max-[350px]:size-8"
          disabled={value >= max}
          onClick={() => change((Math.floor(value / step) + 1) * step)}
        >
          <Plus className="h-4 w-4" />
        </IconButton>
      </div>
    </div>
  )
}

/** Relógio de placas em tela cheia, por cima de qualquer aba do painel */
export function PomodoroScreen({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Dialog.Root open={open} onOpenChange={(next) => !next && onClose()}>
      <Dialog.Portal>
        {/* O fundo também trava a rolagem da aba que ficou atrás */}
        <Dialog.Overlay className="fixed inset-0 z-[70] bg-black" />
        {open && <PomodoroPanel onClose={onClose} />}
      </Dialog.Portal>
    </Dialog.Root>
  )
}

function PomodoroPanel({ onClose }: { onClose: () => void }) {
  const { config, status, phase, now, elapsed, remaining } = usePomodoro()
  const mainButton = useRef<HTMLButtonElement>(null)
  const running = status === 'running'
  const resting = useResting(running)
  useScreenAwake(running)

  // Sair da tela cheia (botão Fechar ou Esc, que o navegador trata sozinho) fecha o relógio
  useEffect(() => {
    const onChange = () => {
      if (!document.fullscreenElement) onClose()
    }
    document.addEventListener('fullscreenchange', onChange)
    return () => document.removeEventListener('fullscreenchange', onChange)
  }, [onClose])

  const total = totalMs(config)
  const time = formatClock(remaining)
  const [minutes, seconds] = time.split(':')
  const mainLabel = running ? 'Pausar' : status === 'paused' ? 'Continuar' : 'Começar'

  return (
    <Dialog.Content
      aria-describedby={undefined}
      onOpenAutoFocus={(event) => {
        event.preventDefault()
        mainButton.current?.focus()
      }}
      // Tocar no aviso de troca de etapa, que fica por cima, não pode fechar o relógio
      onInteractOutside={(event) => event.preventDefault()}
      onEscapeKeyDown={(event) => {
        if (!document.fullscreenElement) return
        event.preventDefault()
        exitFullscreen()
      }}
      className={cn(
        'fixed inset-0 z-[70] flex select-none flex-col bg-black pb-[env(safe-area-inset-bottom)] pt-[env(safe-area-inset-top)] text-[#BDB8BE] outline-none',
        resting && 'cursor-none',
      )}
    >
      <Dialog.Title className="sr-only">Pomodoro</Dialog.Title>

      <div className="flex h-24 shrink-0 items-center justify-center px-2">
        {status === 'idle' ? (
          <div className="flex items-start justify-center sm:gap-8">
            <Setting setting="cycles" label="Ciclos" value={config.cycles} />
            <Setting setting="work" label="Trabalho (min)" value={config.work} />
            <Setting setting="rest" label="Descanso (min)" value={config.rest} />
            <div className="hidden flex-col items-center sm:flex">
              <span className="text-[13px] leading-none text-white/60">Duração total</span>
              <span className="flex h-10 items-center text-base font-semibold tabular-nums text-white">{formatDuration(total)}</span>
            </div>
          </div>
        ) : (
          <p className="flex flex-wrap items-center justify-center gap-x-5 gap-y-1 text-base text-white/60">
            <span className="flex items-center gap-2 font-semibold text-white">
              <span className={cn('h-2 w-2 rounded-full', phase.kind === 'rest' ? 'bg-white/60' : 'bg-brand')} />
              {PHASE_LABEL[phase.kind]}
            </span>
            {phase.kind === 'done' ? (
              <span>{config.cycles === 1 ? '1 ciclo feito' : `${config.cycles} ciclos feitos`}</span>
            ) : (
              <>
                <span>Ciclo {phase.cycle} de {config.cycles}</span>
                <span className="tabular-nums">{running ? `Termina às ${formatHour(now + total - elapsed)}` : 'Pausado'}</span>
              </>
            )}
          </p>
        )}
      </div>

      <div className="grid min-h-0 flex-1 place-items-center [container-type:size]">
        <div
          aria-hidden="true"
          className={cn(
            'flex gap-[calc(var(--card)*0.07)] transition-opacity [--card:min(45cqw,84cqh)] portrait:flex-col portrait:[--card:min(86cqw,43cqh)]',
            status === 'paused' && 'opacity-50',
          )}
        >
          <FlipCard value={minutes} />
          <FlipCard value={seconds} />
        </div>
        <span role="timer" className="sr-only">{time}</span>
      </div>

      <div
        className={cn(
          'flex h-24 shrink-0 items-center justify-center gap-2 transition-opacity duration-300 sm:gap-4',
          resting && 'pointer-events-none opacity-0 has-focus-visible:pointer-events-auto has-focus-visible:opacity-100',
        )}
      >
        <IconButton
          label={config.sound ? 'Desligar som' : 'Ligar som'}
          onClick={() => setConfig({ sound: !config.sound })}
        >
          {config.sound ? <Volume2 className="h-5 w-5" /> : <VolumeX className="h-5 w-5" />}
        </IconButton>
        <IconButton label="Reiniciar" disabled={status === 'idle'} onClick={reset}>
          <RotateCcw className="h-5 w-5" />
        </IconButton>
        <IconButton
          ref={mainButton}
          label={mainLabel}
          className="size-14 border border-white/30 text-white"
          onClick={running ? pause : start}
        >
          {running ? <Pause className="h-6 w-6" /> : <Play className="h-6 w-6 translate-x-px" />}
        </IconButton>
        <IconButton label="Pular etapa" disabled={!running && status !== 'paused'} onClick={skip}>
          <SkipForward className="h-5 w-5" />
        </IconButton>
        <IconButton label="Fechar" onClick={() => (document.fullscreenElement ? exitFullscreen() : onClose())}>
          <X className="h-5 w-5" />
        </IconButton>
      </div>
    </Dialog.Content>
  )
}
