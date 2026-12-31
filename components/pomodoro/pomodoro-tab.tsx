'use client'

import { useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { pathBeforePomodoro } from './pomodoro-button'
import { PomodoroScreen } from './pomodoro-screen'

/** O mesmo relógio, aberto pelo menu; ao fechar volta para a aba de antes */
export function PomodoroTab() {
  const router = useRouter()
  const close = useCallback(() => router.push(pathBeforePomodoro()), [router])
  return <PomodoroScreen open onClose={close} />
}
