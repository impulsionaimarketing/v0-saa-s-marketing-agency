'use client'

import { useSyncExternalStore } from 'react'
import { NAV_ITEMS } from '@/components/layout/nav-items'

const KEY = 'nav-shortcuts'
const CHANGED = 'nav-shortcuts-changed'
export const MAX_SHORTCUTS = 3
const DEFAULT = ['/', '/demandas', '/producao']

let cachedRaw: string | null = null
let cached: string[] = DEFAULT

function read(): string[] {
  let raw: string | null = null
  try {
    raw = localStorage.getItem(KEY)
  } catch {
    return cached
  }
  if (raw === cachedRaw) return cached
  cachedRaw = raw
  cached = DEFAULT
  try {
    const parsed: unknown = JSON.parse(raw || 'null')
    if (Array.isArray(parsed)) {
      const valid = NAV_ITEMS.map((i) => i.href).filter((href) => parsed.includes(href))
      if (valid.length > 0) cached = valid.slice(0, MAX_SHORTCUTS)
    }
  } catch {
    // valor inválido: fica com os atalhos padrão
  }
  return cached
}

function subscribe(onChange: () => void) {
  window.addEventListener('storage', onChange)
  window.addEventListener(CHANGED, onChange)
  return () => {
    window.removeEventListener('storage', onChange)
    window.removeEventListener(CHANGED, onChange)
  }
}

/** Atalhos da barra de baixo, guardados no aparelho de cada pessoa */
export function useNavShortcuts() {
  const shortcuts = useSyncExternalStore(subscribe, read, () => DEFAULT)

  const toggle = (href: string) => {
    const next = shortcuts.includes(href) ? shortcuts.filter((h) => h !== href) : [...shortcuts, href]
    if (next.length === 0 || next.length > MAX_SHORTCUTS) return
    try {
      localStorage.setItem(KEY, JSON.stringify(next))
    } catch {
      return
    }
    window.dispatchEvent(new Event(CHANGED))
  }

  return { shortcuts, toggle }
}
