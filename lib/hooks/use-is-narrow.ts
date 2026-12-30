'use client'

import { useSyncExternalStore } from 'react'

const QUERY = '(width < 40rem)'

function subscribe(onChange: () => void) {
  const media = window.matchMedia(QUERY)
  media.addEventListener('change', onChange)
  return () => media.removeEventListener('change', onChange)
}

/** Verdadeiro na largura de celular (abaixo do ponto `sm` do Tailwind) */
export function useIsNarrow() {
  return useSyncExternalStore(subscribe, () => window.matchMedia(QUERY).matches, () => false)
}
