'use client'

import { useState } from 'react'
import { BadgeCheck, Loader2, Search, X } from 'lucide-react'
import { lookupInstagramId, type InstagramLookup } from '@/lib/data/instagram-lookup'
import type { ProfileSuggestion } from '@/lib/data/publications'
import { parseUsernames } from '@/lib/publishing/usernames'

/** Campo de @ com sugestões e conferência do perfil no Instagram. */
export function UsernameInput({ value, onChange, max, label, suggestions }: {
  value: string[]
  onChange: (v: string[]) => void
  max: number
  label: string
  suggestions: ProfileSuggestion[]
}) {
  const [draft, setDraft] = useState('')
  const [focused, setFocused] = useState(false)
  const [searching, setSearching] = useState(false)
  const [result, setResult] = useState<(InstagramLookup & { query: string }) | null>(null)
  const full = value.length >= max

  const query = draft.trim().replace(/^https?:\/\/(www\.)?instagram\.com\//i, '').replace(/^@+/, '').split(/[/?#]/)[0].toLowerCase()
  const matches = suggestions
    .filter((s) => !value.includes(s.username) && (!query || s.username.includes(query) || s.name?.toLowerCase().includes(query)))
    .slice(0, 6)

  const add = (names: string) => {
    onChange([...new Set([...value, ...parseUsernames(names)])].slice(0, max))
    setDraft('')
    setResult(null)
  }

  const search = async () => {
    if (!query) return
    setSearching(true)
    const r = await lookupInstagramId(query).catch(() => ({ ok: false, error: 'Não consegui consultar agora.' }))
    setResult({ ...r, query })
    setSearching(false)
  }

  const shown = result && result.query === query ? result : null
  // não deixa o campo perder o foco (e fechar a lista) ao clicar numa opção
  const keep = (e: React.MouseEvent) => e.preventDefault()

  return (
    <div className="space-y-1.5">
      <div className="flex min-h-10 flex-wrap items-center gap-1.5 rounded-md border border-input bg-background px-2 py-1.5 focus-within:ring-2 focus-within:ring-ring">
        {value.map((name) => (
          <span key={name} className="flex items-center gap-1 rounded-full bg-primary/15 py-0.5 pl-2.5 pr-1 text-sm text-foreground">
            @{name}
            <button type="button" aria-label={`Remover @${name}`} onClick={() => onChange(value.filter((n) => n !== name))}
              className="rounded-full p-0.5 text-muted-foreground hover:bg-primary/20 hover:text-foreground">
              <X className="h-3 w-3" />
            </button>
          </span>
        ))}
        {!full && (
          <input
            aria-label={label}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onFocus={() => setFocused(true)}
            onBlur={() => { setFocused(false); if (query) add(query) }}
            onKeyDown={(e) => {
              if (['Enter', ',', ' '].includes(e.key)) { e.preventDefault(); if (query) add(query) }
              else if (e.key === 'Backspace' && !draft) onChange(value.slice(0, -1))
            }}
            placeholder={value.length ? 'Adicionar outro' : 'Pesquisar @ ou nome'}
            className="min-w-32 flex-1 bg-transparent px-1 text-sm outline-none placeholder:text-muted-foreground"
          />
        )}
      </div>

      {!full && focused && (matches.length > 0 || query) && (
        <div onMouseDown={keep} className="overflow-hidden rounded-md border bg-popover text-popover-foreground shadow-md">
          {matches.length > 0 && (
            <>
              <p className="px-3 pt-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Sugestões</p>
              {matches.map((s) => (
                <button key={s.username} type="button" onClick={() => add(s.username)}
                  className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-sm hover:bg-muted">
                  <span className="font-medium">@{s.username}</span>
                  {s.name && <span className="truncate text-xs text-muted-foreground">{s.name}</span>}
                </button>
              ))}
            </>
          )}
          {query && !shown && (
            <button type="button" onClick={search} disabled={searching}
              className="flex w-full items-center gap-2 border-t px-3 py-2 text-left text-sm text-primary hover:bg-muted">
              {searching ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
              {searching ? 'Procurando...' : `Ver se @${query} existe no Instagram`}
            </button>
          )}
          {shown && (
            <div className="flex items-center gap-2 border-t px-3 py-2 text-sm">
              {shown.ok ? (
                <>
                  <BadgeCheck className="h-4 w-4 shrink-0 text-primary" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">@{shown.username}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {[shown.name, shown.followers != null ? `${shown.followers.toLocaleString('pt-BR')} seguidores` : null].filter(Boolean).join(' · ')}
                    </p>
                  </div>
                </>
              ) : (
                <p className="min-w-0 flex-1 text-xs text-muted-foreground">
                  {shown.error?.startsWith('Não encontrei')
                    ? 'Não consegui conferir este @. Ele pode existir mesmo assim: a consulta só enxerga contas profissionais. Se o @ está certo, pode adicionar.'
                    : shown.error}
                </p>
              )}
              <button type="button" onClick={() => add(shown.ok ? shown.username || query : query)}
                className="shrink-0 rounded-md border px-2 py-1 text-xs font-medium hover:bg-muted">
                {shown.ok ? 'Adicionar' : 'Adicionar @'}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
