// Motor do Pomodoro. O tempo é calculado pelo horário em que o relógio começou,
// então ele continua certo ao trocar de aba do painel, recarregar ou minimizar.
// Tudo fica guardado no aparelho (localStorage), sem passar pelo banco.

import { toast } from 'sonner'

export interface PomodoroConfig {
  cycles: number
  /** Minutos de trabalho por ciclo */
  work: number
  /** Minutos de descanso entre um ciclo e outro */
  rest: number
  sound: boolean
}

export type PomodoroStatus = 'idle' | 'running' | 'paused' | 'done'

interface PomodoroState {
  config: PomodoroConfig
  status: PomodoroStatus
  /** Tempo já contado antes do último "começar", em ms */
  elapsed: number
  /** Quando o relógio começou a andar pela última vez */
  startedAt: number
}

export interface PomodoroPhase {
  kind: 'work' | 'rest' | 'done'
  /** Posição na sequência trabalho, descanso, trabalho... */
  index: number
  cycle: number
  start: number
  duration: number
}

export interface PomodoroSnapshot {
  state: PomodoroState
  now: number
}

export const LIMITS = {
  cycles: { min: 1, max: 12, step: 1 },
  work: { min: 1, max: 180, step: 5 },
  rest: { min: 1, max: 60, step: 1 },
} as const

export const PHASE_LABEL = { work: 'Trabalho', rest: 'Descanso', done: 'Concluído' } as const

const KEY = 'pomodoro'
const ALERTED_KEY = 'pomodoro-alerted'
const MINUTE = 60_000
/** Depois disso o aviso já não serve: o aparelho estava suspenso quando a etapa virou */
const LATE_LIMIT = 90_000

const DEFAULT_STATE: PomodoroState = {
  config: { cycles: 4, work: 25, rest: 5, sound: true },
  status: 'idle',
  elapsed: 0,
  startedAt: 0,
}

// ─── Contas ──────────────────────────────────────────────────────────────────

/** O último ciclo termina no trabalho, sem descanso depois */
export function totalMs({ cycles, work, rest }: PomodoroConfig) {
  return (cycles * work + (cycles - 1) * rest) * MINUTE
}

export function elapsedMs({ state, now }: PomodoroSnapshot) {
  const running = state.status === 'running' ? Math.max(0, now - state.startedAt) : 0
  return Math.min(state.elapsed + running, totalMs(state.config))
}

export function phaseAt(config: PomodoroConfig, elapsed: number): PomodoroPhase {
  const total = totalMs(config)
  if (elapsed >= total) {
    return { kind: 'done', index: config.cycles * 2 - 1, cycle: config.cycles, start: total, duration: 0 }
  }
  const work = config.work * MINUTE
  const block = work + config.rest * MINUTE
  const position = Math.floor(elapsed / block)
  const resting = elapsed - position * block >= work
  return {
    kind: resting ? 'rest' : 'work',
    index: position * 2 + (resting ? 1 : 0),
    cycle: position + 1,
    start: position * block + (resting ? work : 0),
    duration: resting ? block - work : work,
  }
}

export function formatClock(ms: number) {
  const seconds = Math.ceil(ms / 1000)
  return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`
}

export function clampSetting(key: keyof typeof LIMITS, value: number) {
  const { min, max } = LIMITS[key]
  return Math.min(max, Math.max(min, Math.round(value)))
}

// ─── Estado guardado ─────────────────────────────────────────────────────────

const SERVER_SNAPSHOT: PomodoroSnapshot = { state: DEFAULT_STATE, now: 0 }
let snapshot = SERVER_SNAPSHOT
let ready = false
let lastIndex = 0
const listeners = new Set<() => void>()

function parse(raw: string | null): PomodoroState {
  try {
    const saved = JSON.parse(raw || 'null') as Partial<PomodoroState> | null
    if (!saved) return DEFAULT_STATE
    const config = { ...DEFAULT_STATE.config, ...saved.config }
    for (const key of ['cycles', 'work', 'rest'] as const) {
      config[key] = clampSetting(key, Number(config[key]) || DEFAULT_STATE.config[key])
    }
    const status = (['running', 'paused', 'done'] as const).find((s) => s === saved.status) ?? 'idle'
    return {
      config: { ...config, sound: config.sound !== false },
      status,
      elapsed: status === 'idle' ? 0 : Math.max(0, Number(saved.elapsed) || 0),
      // Se o relógio do aparelho foi atrasado, a contagem segue de agora em vez de travar
      startedAt: Math.min(Number(saved.startedAt) || 0, Date.now()),
    }
  } catch {
    return DEFAULT_STATE
  }
}

function publish(state: PomodoroState) {
  snapshot = { state, now: Date.now() }
  listeners.forEach((listener) => listener())
  updateTitle()
  updateTicker()
}

function commit(state: PomodoroState) {
  publish(state)
  // Mudança feita aqui (pular, recomeçar) não dispara aviso de troca de etapa
  lastIndex = phaseAt(state.config, elapsedMs(snapshot)).index
  try {
    localStorage.setItem(KEY, JSON.stringify(state))
  } catch {
    // sem armazenamento: vale só enquanto o painel estiver aberto
  }
}

function readSaved() {
  try {
    return parse(localStorage.getItem(KEY))
  } catch {
    return DEFAULT_STATE
  }
}

function init() {
  ready = true
  const saved = readSaved()
  // Ao abrir o painel de novo, uma sessão concluída volta ao começo
  const state: PomodoroState = saved.status === 'done' ? { ...saved, status: 'idle', elapsed: 0 } : saved
  snapshot = { state, now: Date.now() }
  lastIndex = phaseAt(state.config, elapsedMs(snapshot)).index
  updateTicker()

  // Painel aberto em mais de uma guia do navegador: todas mostram o mesmo relógio
  window.addEventListener('storage', (event) => {
    if (event.key !== KEY) return
    publish(parse(event.newValue))
    lastIndex = phaseAt(snapshot.state.config, elapsedMs(snapshot)).index
  })
  // O navegador só libera som depois de um toque; cobre o caso de recarregar com o relógio andando
  const unlock = () => {
    if (snapshot.state.status === 'running') unlockAudio()
  }
  window.addEventListener('pointerdown', unlock)
  window.addEventListener('keydown', unlock)
}

export function subscribe(listener: () => void) {
  if (!ready) init()
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function getSnapshot() {
  return snapshot
}

export function getServerSnapshot() {
  return SERVER_SNAPSHOT
}

// ─── Ações ───────────────────────────────────────────────────────────────────

export function start() {
  const { state } = snapshot
  unlockAudio()
  commit({
    ...state,
    status: 'running',
    elapsed: state.status === 'paused' ? state.elapsed : 0,
    startedAt: Date.now(),
  })
}

export function pause() {
  const { state } = snapshot
  if (state.status !== 'running') return
  commit({ ...state, status: 'paused', elapsed: elapsedMs({ state, now: Date.now() }) })
}

export function reset() {
  commit({ ...snapshot.state, status: 'idle', elapsed: 0 })
}

/** Vai direto para a próxima etapa, andando ou pausado */
export function skip() {
  const { state } = snapshot
  if (state.status !== 'running' && state.status !== 'paused') return
  const phase = phaseAt(state.config, elapsedMs({ state, now: Date.now() }))
  const elapsed = phase.start + phase.duration
  commit({
    ...state,
    status: elapsed >= totalMs(state.config) ? 'done' : state.status,
    elapsed,
    startedAt: Date.now(),
  })
}

export function setConfig(change: Partial<PomodoroConfig>) {
  const { state } = snapshot
  commit({ ...state, config: { ...state.config, ...change } })
}

// ─── Tela cheia ──────────────────────────────────────────────────────────────

/** Precisa ser chamada no próprio clique. No iPhone não existe: o relógio só cobre o painel. */
export function enterFullscreen() {
  if (!document.fullscreenElement) void document.documentElement.requestFullscreen?.().catch(() => {})
}

export function exitFullscreen() {
  if (document.fullscreenElement) void document.exitFullscreen().catch(() => {})
}

// ─── Relógio andando ─────────────────────────────────────────────────────────

let stopTicker: (() => void) | null = null

function updateTicker() {
  const running = snapshot.state.status === 'running'
  if (running && !stopTicker) stopTicker = startTicker(tick)
  if (!running && stopTicker) {
    stopTicker()
    stopTicker = null
  }
}

// Com a guia em segundo plano o navegador segura os timers por até 1 minuto;
// dentro de um worker eles continuam no ritmo e o aviso toca na hora certa.
function startTicker(onTick: () => void) {
  try {
    const url = URL.createObjectURL(new Blob(['setInterval(() => postMessage(0), 250)'], { type: 'text/javascript' }))
    const worker = new Worker(url)
    URL.revokeObjectURL(url)
    worker.onmessage = onTick
    return () => worker.terminate()
  } catch {
    const timer = setInterval(onTick, 250)
    return () => clearInterval(timer)
  }
}

function tick() {
  const { state } = snapshot
  // Mensagem do worker que já estava na fila quando o relógio parou
  if (state.status !== 'running') return
  const now = Date.now()
  const phase = phaseAt(state.config, elapsedMs({ state, now }))

  if (phase.index !== lastIndex) {
    lastIndex = phase.index
    const late = state.elapsed + (now - state.startedAt) - phase.start
    if (late < LATE_LIMIT) announce(state, phase)
  }
  if (phase.kind === 'done') {
    commit({ ...state, status: 'done', elapsed: totalMs(state.config) })
    return
  }
  snapshot = { state, now }
  listeners.forEach((listener) => listener())
  updateTitle()
}

let originalTitle: string | null = null

/** Tempo restante no nome da guia do navegador, para acompanhar de outro site */
function updateTitle() {
  if (snapshot.state.status === 'running') {
    const elapsed = elapsedMs(snapshot)
    const phase = phaseAt(snapshot.state.config, elapsed)
    if (phase.kind === 'done') return
    originalTitle ??= document.title
    const title = `${formatClock(phase.start + phase.duration - elapsed)} · ${PHASE_LABEL[phase.kind]}`
    if (document.title !== title) document.title = title
  } else if (originalTitle !== null) {
    document.title = originalTitle
    originalTitle = null
  }
}

// ─── Avisos ──────────────────────────────────────────────────────────────────

function announce(state: PomodoroState, phase: PomodoroPhase) {
  // Com o painel aberto em duas guias, só a primeira avisa
  const key = `${state.startedAt}-${phase.index}`
  try {
    if (localStorage.getItem(ALERTED_KEY) === key) return
    localStorage.setItem(ALERTED_KEY, key)
  } catch {
    // sem armazenamento: avisa mesmo assim
  }

  const { config } = state
  const title = { work: 'Hora de trabalhar', rest: 'Hora de descansar', done: 'Pomodoro concluído' }[phase.kind]
  const body = {
    work: `Ciclo ${phase.cycle} de ${config.cycles}, ${config.work} min`,
    rest: `${config.rest} min de descanso`,
    done: config.cycles === 1 ? '1 ciclo feito' : `${config.cycles} ciclos feitos`,
  }[phase.kind]

  if (config.sound) chime(phase.kind)
  toast(title, { description: body, duration: 8000 })
  if (document.hidden) void notify(title, body)
}

/** Notificação do sistema, só para quem já ativou as notificações do painel */
async function notify(title: string, body: string) {
  if (!('Notification' in window) || Notification.permission !== 'granted') return
  const options = { body, icon: '/icon-192.png', badge: '/notif/badge.png', tag: 'pomodoro', data: { url: '/pomodoro' } }
  try {
    const registration = await navigator.serviceWorker?.getRegistration()
    if (registration) await registration.showNotification(title, options)
    else new Notification(title, options)
  } catch {
    // aparelho não deixou notificar: ficam o som e o aviso na tela
  }
}

let audio: AudioContext | null = null

function unlockAudio() {
  try {
    audio ??= new AudioContext()
    if (audio.state !== 'running') void audio.resume().catch(() => {})
  } catch {
    // navegador sem áudio: ficam os avisos na tela
  }
}

// Sobe quando é hora de trabalhar, desce quando é hora de descansar
const NOTES = { work: [523.25, 659.25, 783.99], rest: [783.99, 659.25, 523.25], done: [523.25, 659.25, 783.99, 1046.5] }

function chime(kind: PomodoroPhase['kind']) {
  unlockAudio()
  if (!audio) return
  const begin = audio.currentTime + 0.05
  NOTES[kind].forEach((frequency, index) => {
    const at = begin + index * 0.22
    const oscillator = audio!.createOscillator()
    const gain = audio!.createGain()
    oscillator.type = 'sine'
    oscillator.frequency.value = frequency
    gain.gain.setValueAtTime(0.0001, at)
    gain.gain.exponentialRampToValueAtTime(0.35, at + 0.02)
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 1.1)
    oscillator.connect(gain).connect(audio!.destination)
    oscillator.start(at)
    oscillator.stop(at + 1.2)
  })
}
