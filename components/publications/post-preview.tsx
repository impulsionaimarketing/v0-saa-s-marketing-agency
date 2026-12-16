'use client'

import { Bookmark, Heart, ImageIcon, MessageCircle, Send, UserRound } from 'lucide-react'
import type { PublicationFormat, PublicationMedia } from '@/lib/data/publications'

/** Rascunho de como o post aparece no Instagram. É só uma aproximação. */
export function PostPreview({ format, username, media, coverUrl, caption, collaborators, tags }: {
  format: PublicationFormat
  username: string
  media: PublicationMedia[]
  coverUrl: string
  caption: string
  collaborators: string[]
  tags: string[]
}) {
  const vertical = format === 'reels' || format === 'story'
  const name = username.replace(/^@/, '') || 'perfil'
  const first = media[0]

  return (
    <div className="mx-auto w-full max-w-[260px] overflow-hidden rounded-2xl border bg-card shadow-sm">
      <div className="flex items-center gap-2 p-2.5">
        <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-semibold uppercase text-primary-foreground">
          {name[0]}
        </div>
        <p className="truncate text-xs font-semibold">
          {name}
          {collaborators.length > 0 && (
            <span className="font-normal text-muted-foreground">
              {' '}e {collaborators.length === 1 ? collaborators[0] : `outros ${collaborators.length}`}
            </span>
          )}
        </p>
      </div>

      <div className={`relative flex items-center justify-center bg-muted ${vertical ? 'aspect-[9/16]' : 'aspect-[4/5]'}`}>
        {coverUrl && format === 'reels' ? (
          <img src={coverUrl} alt="Capa" className="h-full w-full object-cover" />
        ) : first?.type === 'video' ? (
          <video src={first.url} className="h-full w-full object-cover" muted controls preload="metadata" />
        ) : first ? (
          <img src={first.url} alt="Prévia" className="h-full w-full object-cover" />
        ) : (
          <div className="flex flex-col items-center gap-1 text-xs text-muted-foreground">
            <ImageIcon className="h-6 w-6" />
            Sem mídia ainda
          </div>
        )}
        {tags.length > 0 && (
          <span className="absolute bottom-2 left-2 flex max-w-[90%] items-center gap-1 rounded-full bg-black/70 px-2 py-1 text-[11px] text-white">
            <UserRound className="h-3 w-3 shrink-0" />
            <span className="truncate">{tags.map((t) => `@${t}`).join(' ')}</span>
          </span>
        )}
        {format === 'carrossel' && media.length > 1 && (
          <span className="absolute right-2 top-2 rounded-full bg-black/70 px-2 py-0.5 text-[11px] text-white">1/{media.length}</span>
        )}
      </div>

      {format !== 'story' && (
        <div className="space-y-1.5 p-2.5">
          <div className="flex items-center gap-3 text-muted-foreground">
            <Heart className="h-4 w-4" />
            <MessageCircle className="h-4 w-4" />
            <Send className="h-4 w-4" />
            <Bookmark className="ml-auto h-4 w-4" />
          </div>
          <p className="line-clamp-3 whitespace-pre-line text-xs">
            <span className="font-semibold">{name}</span>{' '}
            {caption || <span className="text-muted-foreground">A legenda aparece aqui.</span>}
          </p>
        </div>
      )}
    </div>
  )
}
