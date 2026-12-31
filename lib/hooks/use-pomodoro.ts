'use client'

import { useSyncExternalStore } from 'react'
import { elapsedMs, getServerSnapshot, getSnapshot, phaseAt, subscribe } from '@/lib/pomodoro'

/** Relógio do Pomodoro: o mesmo em qualquer aba do painel */
export function usePomodoro() {
  const snapshot = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)
  const { config, status } = snapshot.state
  const elapsed = elapsedMs(snapshot)
  const phase = phaseAt(config, elapsed)
  return {
    config,
    status,
    phase,
    now: snapshot.now,
    elapsed,
    /** Quanto falta para a etapa atual acabar, em ms */
    remaining: phase.start + phase.duration - elapsed,
    /** Relógio em uso: andando ou pausado no meio */
    active: status === 'running' || status === 'paused',
  }
}
