"use client"

import Image from "next/image"
import { Card } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import {
  Video,
  Image as ImageIcon,
  Instagram,
  Pencil,
  CalendarClock,
  FolderInput,
  Trash2,
  Folder,
  GripVertical,
  MoreVertical,
} from "lucide-react"
import { SCHEDULE_STATUS_LABELS, type StoryContent } from "@/lib/types/stories"

function formatDateTime(value?: string | null): string {
  if (!value) return ""
  try {
    return new Date(value).toLocaleString("pt-BR", {
      day: "2-digit",
      month: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    })
  } catch {
    return ""
  }
}

const STATUS_TONE: Record<string, string> = {
  scheduled: "bg-primary/15 text-primary",
  paused: "bg-muted text-muted-foreground",
  published: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
  failed: "bg-destructive/15 text-destructive",
}

interface ContentCardProps {
  content: StoryContent
  selected: boolean
  /** Mostra o nome da pasta (desnecessário quando ela já está aberta) */
  showFolder?: boolean
  onToggleSelect: (id: string, shiftKey: boolean) => void
  onEdit: (content: StoryContent) => void
  onSchedule: (content: StoryContent) => void
  onMove: (content: StoryContent) => void
  onDelete: (content: StoryContent) => void
  // Drag & Drop (opcional). Quando `sortable` é true, exibe o handle de arrastar.
  sortable?: boolean
  isDragging?: boolean
  dragHandleProps?: React.HTMLAttributes<HTMLButtonElement>
}

export function ContentCard({
  content,
  selected,
  showFolder = true,
  onToggleSelect,
  onEdit,
  onSchedule,
  onMove,
  onDelete,
  sortable = false,
  isDragging = false,
  dragHandleProps,
}: ContentCardProps) {
  const title = content.name || content.caption || "Sem nome"
  const inFolder = Boolean(content.folder_id)
  // Agendamento individual só vale para mídias "Sem pasta". Mídias em pasta
  // são publicadas pela automação da própria pasta.
  const status = inFolder ? undefined : content.schedule?.status
  const nextExecution = inFolder ? null : content.schedule?.next_execution

  return (
    <Card
      className={`group relative !gap-0 overflow-hidden !py-0 bg-card transition-all ${
        selected ? "ring-2 ring-primary" : "hover:shadow-md"
      } ${content.is_active ? "" : "opacity-60"} ${
        isDragging ? "opacity-50 shadow-lg ring-2 ring-primary" : ""
      }`}
    >
      {/* Thumbnail */}
      <div className="relative aspect-[4/5] overflow-hidden bg-muted">
        {content.type === "video" && content.file_url && !content.thumbnail_url ? (
          <video
            src={`${content.file_url}#t=0.5`}
            preload="metadata"
            muted
            playsInline
            aria-label={title}
            className="absolute inset-0 h-full w-full object-cover"
          />
        ) : content.thumbnail_url || content.file_url ? (
          <Image
            src={content.thumbnail_url || content.file_url || "/placeholder.svg"}
            alt={title}
            fill
            className="object-cover"
            crossOrigin="anonymous"
            unoptimized
          />
        ) : (
          <div className="flex h-full items-center justify-center">
            <ImageIcon className="h-8 w-8 text-muted-foreground" />
          </div>
        )}

        {/* Checkbox de seleção */}
        <div
          className={`absolute left-2 top-2 flex rounded-md bg-background/80 p-1 backdrop-blur transition-opacity ${
            selected ? "opacity-100" : "lg:opacity-0 lg:focus-within:opacity-100 lg:group-hover:opacity-100"
          }`}
        >
          <Checkbox
            checked={selected}
            onClick={(e) => onToggleSelect(content.id, (e as React.MouseEvent).shiftKey)}
            aria-label={`Selecionar ${title}`}
          />
        </div>

        {/* Tipo e origem */}
        <div className="absolute right-2 top-2 flex items-center gap-1 rounded-md bg-background/85 p-1">
          {content.source === "instagram" && <Instagram className="h-3.5 w-3.5" aria-label="Do Instagram" />}
          {content.type === "video" ? (
            <Video className="h-3.5 w-3.5" aria-label="Vídeo" />
          ) : (
            <ImageIcon className="h-3.5 w-3.5" aria-label="Imagem" />
          )}
        </div>

        {/* Ações ao passar o mouse */}
        <div className="absolute inset-x-0 bottom-0 hidden translate-y-full items-center justify-center gap-1 bg-background/90 p-2 backdrop-blur transition-transform focus-within:translate-y-0 group-hover:translate-y-0 lg:flex">
          <HoverAction label="Editar" onClick={() => onEdit(content)}>
            <Pencil className="h-4 w-4" />
          </HoverAction>
          {!inFolder && (
            <HoverAction label="Programar" onClick={() => onSchedule(content)}>
              <CalendarClock className="h-4 w-4" />
            </HoverAction>
          )}
          <HoverAction label="Mover" onClick={() => onMove(content)}>
            <FolderInput className="h-4 w-4" />
          </HoverAction>
          <HoverAction label="Excluir" destructive onClick={() => onDelete(content)}>
            <Trash2 className="h-4 w-4" />
          </HoverAction>
        </div>
      </div>

      {/* Metadados */}
      <div className="flex items-start gap-1 py-2 pl-2 pr-1">
        {sortable && (
          <button
            type="button"
            {...dragHandleProps}
            className="-ml-1 shrink-0 cursor-grab touch-none rounded p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground active:cursor-grabbing"
            aria-label={`Arrastar para reordenar ${title}`}
          >
            <GripVertical className="h-4 w-4" />
          </button>
        )}
        <div className="min-w-0 flex-1 py-0.5">
          <p className="truncate text-sm font-medium text-foreground" title={title}>
            {title}
          </p>
          {inFolder ? (
            showFolder && (
              <p className="flex items-center gap-1 text-xs text-muted-foreground">
                <Folder className="h-3 w-3 shrink-0" />
                <span className="truncate">{content.folder_name || "Pasta"}</span>
              </p>
            )
          ) : (
            <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-muted-foreground">
              {status ? (
                <Badge variant="secondary" className={`text-[11px] font-medium ${STATUS_TONE[status]}`}>
                  {SCHEDULE_STATUS_LABELS[status]}
                </Badge>
              ) : (
                <span>Sem agendamento</span>
              )}
              {nextExecution && <span>{formatDateTime(nextExecution)}</span>}
            </div>
          )}
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              className="flex h-9 w-8 shrink-0 items-center justify-center rounded text-muted-foreground lg:hidden"
              aria-label={`Ações de ${title}`}
            >
              <MoreVertical className="h-4 w-4" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={() => onEdit(content)}>
              <Pencil className="h-4 w-4" />
              Editar
            </DropdownMenuItem>
            {!inFolder && (
              <DropdownMenuItem onClick={() => onSchedule(content)}>
                <CalendarClock className="h-4 w-4" />
                Programar
              </DropdownMenuItem>
            )}
            <DropdownMenuItem onClick={() => onMove(content)}>
              <FolderInput className="h-4 w-4" />
              Mover
            </DropdownMenuItem>
            <DropdownMenuItem className="text-destructive focus:text-destructive" onClick={() => onDelete(content)}>
              <Trash2 className="h-4 w-4" />
              Excluir
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </Card>
  )
}

function HoverAction({
  label,
  children,
  onClick,
  destructive,
}: {
  label: string
  children: React.ReactNode
  onClick: () => void
  destructive?: boolean
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className={`h-8 w-8 ${destructive ? "text-destructive hover:text-destructive" : ""}`}
          onClick={onClick}
          aria-label={label}
        >
          {children}
        </Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  )
}
