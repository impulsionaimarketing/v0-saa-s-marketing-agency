'use client'

import { useEffect, useRef } from 'react'

/** Abre o formulário de criação quando a página é aberta com ?novo=1 (botão criar da barra) */
export function useCreateParam(onCreate: () => void) {
  const callback = useRef(onCreate)
  callback.current = onCreate

  useEffect(() => {
    const url = new URL(window.location.href)
    if (url.searchParams.get('novo') !== '1') return
    url.searchParams.delete('novo')
    window.history.replaceState(window.history.state, '', url)
    callback.current()
  }, [])
}
