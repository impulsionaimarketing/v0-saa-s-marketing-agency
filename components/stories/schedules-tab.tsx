"use client"

import { useMemo, useState } from "react"
import Image from "next/image"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import type { FolderPlan } from "@/lib/stories/folder-plans"
import { FilterPill, PillRow, SectionTitle, StatusTag } from "@/components/shared/screen-kit"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import {
  Search,
  ChevronRight,
  Folder,
  CalendarClock,
  Video,
  Image as ImageIcon,
  Pause,
  Play,
  Pencil,
  Trash2,
} from "lucide-react"
import { toast } from "sonner"
import type { StorySchedule, ScheduleConfigInput } from "@/lib/types/stories"
import {
  getScheduleDisplayStatus,
  formatAutomationFrequency,
  formatScheduleFrequency,
  FOLDER_STATUS_LABELS,
  formatDateTimeBR,
  formatTimeBR,
  SCHEDULE_DISPLAY_STATUS_LABELS,
  SCHEDULE_DISPLAY_STATUS_STYLES,
  type ScheduleDisplayStatus,
} from "@/lib/utils/schedule-display"
import { ScheduleDetailModal } from "@/components/stories/schedule-detail-modal"
import { EditScheduleDialog } from "@/components/stories/edit-schedule-dialog"

type StatusFilter = "all" | ScheduleDisplayStatus
type SortOption = "next" | "recent" | "name"

interface SchedulesTabProps {
  schedules: StorySchedule[]
  folderPlans: FolderPlan[]
  onOpenFolder: (plan: FolderPlan) => void
  loading: boolean
  onUpdate: (id: string, config: ScheduleConfigInput) => Promise<void>
  onAction: (id: string, action: "pause" | "resume" | "duplicate") => Promise<void>
  onDelete: (id: string) => Promise<void>
}

export function SchedulesTab({
  schedules,
  folderPlans,
  onOpenFolder,
  loading,
  onUpdate,
  onAction,
  onDelete,
}: SchedulesTabProps) {
  const [search, setSearch] = useState("")
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all")
  const [sort, setSort] = useState<SortOption>("next")

  const [detail, setDetail] = useState<StorySchedule | null>(null)
  const [editing, setEditing] = useState<StorySchedule | null>(null)
  const [deleting, setDeleting] = useState<StorySchedule | null>(null)

  const filtered = useMemo(() => {
    let list = schedules
    if (statusFilter !== "all") {
      list = list.filter((s) => getScheduleDisplayStatus(s) === statusFilter)
    }
    const q = search.trim().toLowerCase()
    if (q) {
      list = list.filter((s) =>
        [s.content_name, s.folder_name, s.company_name].some((v) => v?.toLowerCase().includes(q)),
      )
    }
    const sorted = [...list]
    sorted.sort((a, b) => {
      if (sort === "name") return (a.content_name || "").localeCompare(b.content_name || "")
      if (sort === "recent") {
        return new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      }
      // next execution ascending (nulos por último)
      const na = a.next_execution ? new Date(a.next_execution).getTime() : Infinity
      const nb = b.next_execution ? new Date(b.next_execution).getTime() : Infinity
      return na - nb
    })
    return sorted
  }, [schedules, statusFilter, search, sort])

  const visiblePlans = useMemo(() => {
    const q = search.trim().toLowerCase()
    return folderPlans
      .filter((p) => (statusFilter === "all" || p.status === statusFilter) && p.folder.name.toLowerCase().includes(q))
      .sort((a, b) => {
        if (sort === "name") return a.folder.name.localeCompare(b.folder.name)
        if (sort === "recent") return new Date(b.automation.created_at).getTime() - new Date(a.automation.created_at).getTime()
        return (a.next?.getTime() ?? Infinity) - (b.next?.getTime() ?? Infinity) || 0
      })
  }, [folderPlans, statusFilter, search, sort])

  const handleToggle = async (schedule: StorySchedule) => {
    const status = getScheduleDisplayStatus(schedule)
    if (status === "finished") return
    try {
      await onAction(schedule.id, status === "paused" ? "resume" : "pause")
      toast.success(status === "paused" ? "Agendamento retomado." : "Agendamento pausado.")
      setDetail(null)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Erro ao atualizar agendamento.")
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="relative min-w-0 flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Pesquisar agendamentos"
            aria-label="Pesquisar agendamentos"
            className="rounded-xl bg-card pl-9"
          />
        </div>
        <PillRow>
          <FilterPill
            label="Status"
            value={statusFilter}
            onChange={(v) => setStatusFilter(v as StatusFilter)}
            options={[
              { value: "all", label: "Todos os status" },
              { value: "active", label: "Ativo" },
              { value: "paused", label: "Pausado" },
              { value: "finished", label: "Finalizado" },
            ]}
          />
          <FilterPill
            label="Ordenar"
            value={sort}
            allValue={sort}
            onChange={(v) => setSort(v as SortOption)}
            options={[
              { value: "next", label: "Próxima execução" },
              { value: "recent", label: "Mais recentes" },
              { value: "name", label: "Nome" },
            ]}
          />
        </PillRow>
      </div>

      {/* Lista */}
      {loading ? (
        <div className="space-y-3">
          {[...Array(5)].map((_, i) => (
            <Skeleton key={i} className="h-20 w-full rounded-xl" />
          ))}
        </div>
      ) : filtered.length === 0 && visiblePlans.length === 0 ? (
        <Card className="border-dashed bg-card">
          <CardContent className="flex flex-col items-center justify-center py-8 text-center">
            <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-muted">
              <CalendarClock className="h-7 w-7 text-muted-foreground" />
            </div>
            <h3 className="text-base font-medium text-foreground">
              {search || statusFilter !== "all"
                ? "Nenhum agendamento encontrado"
                : "Nenhum agendamento ainda"}
            </h3>
            <p className="mt-1 max-w-sm text-sm text-muted-foreground">
              {search || statusFilter !== "all"
                ? "Tente ajustar a pesquisa ou os filtros."
                : "Programe uma pasta ou mídias na aba Conteúdos para vê-las aqui."}
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-2">
          {visiblePlans.length > 0 && <SectionTitle>Pastas</SectionTitle>}
          {visiblePlans.map((plan) => (
            <FolderPlanRow key={plan.automation.id} plan={plan} onOpen={() => onOpenFolder(plan)} />
          ))}
          {filtered.length > 0 && folderPlans.length > 0 && (
            <div className="pt-2">
              <SectionTitle>Mídias avulsas</SectionTitle>
            </div>
          )}
          {filtered.map((schedule) => (
            <ScheduleRow
              key={schedule.id}
              schedule={schedule}
              onOpen={() => setDetail(schedule)}
              onEdit={() => setEditing(schedule)}
              onToggle={() => handleToggle(schedule)}
              onDelete={() => setDeleting(schedule)}
            />
          ))}
        </div>
      )}

      {/* Detalhe */}
      <ScheduleDetailModal
        schedule={detail}
        open={!!detail}
        onClose={() => setDetail(null)}
        onEdit={(s) => {
          setDetail(null)
          setEditing(s)
        }}
        onToggle={handleToggle}
        onDelete={(s) => {
          setDetail(null)
          setDeleting(s)
        }}
      />

      {/* Editar */}
      <EditScheduleDialog
        open={!!editing}
        schedule={editing}
        onClose={() => setEditing(null)}
        onSave={onUpdate}
      />

      {/* Excluir */}
      <AlertDialog open={!!deleting} onOpenChange={(o) => !o && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir agendamento?</AlertDialogTitle>
            <AlertDialogDescription>
              Esta ação não pode ser desfeita. A mídia não será excluída, apenas a programação.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={async () => {
                if (!deleting) return
                try {
                  await onDelete(deleting.id)
                  toast.success("Agendamento excluído.")
                } catch {
                  toast.error("Erro ao excluir agendamento.")
                } finally {
                  setDeleting(null)
                }
              }}
            >
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

function FolderPlanRow({ plan, onOpen }: { plan: FolderPlan; onOpen: () => void }) {
  const { folder, automation, status, next, perSend } = plan
  const stuck = status === "active" && !next

  return (
    <button
      type="button"
      onClick={onOpen}
      className="flex w-full items-center gap-3 rounded-xl border border-border bg-card p-3 text-left transition-colors hover:bg-muted/40"
    >
      <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg bg-secondary">
        <Folder className="h-6 w-6 text-muted-foreground" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2">
          <span className="truncate text-sm font-medium text-foreground">{folder.name}</span>
          <StatusTag tone={stuck || status === "paused" ? "warning" : status === "active" ? "success" : "neutral"}>
            {stuck ? "Sem envio" : FOLDER_STATUS_LABELS[status]}
          </StatusTag>
        </span>
        <span className="mt-0.5 block text-xs text-muted-foreground">
          {formatAutomationFrequency(automation)}, {formatTimeBR(automation.execution_time)}
          {perSend > 0 && ` · ${perSend} ${perSend === 1 ? "story" : "stories"} por envio`}
        </span>
        <span className="block text-xs text-muted-foreground">
          {next
            ? `Próxima: ${formatDateTimeBR(next.toISOString())}`
            : stuck
              ? "Nenhum envio marcado. Confira as mídias: precisam ser vídeo ou JPG."
              : "Nenhum envio marcado."}
        </span>
      </span>
      <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
    </button>
  )
}

function ScheduleRow({
  schedule,
  onOpen,
  onEdit,
  onToggle,
  onDelete,
}: {
  schedule: StorySchedule
  onOpen: () => void
  onEdit: () => void
  onToggle: () => void
  onDelete: () => void
}) {
  const status = getScheduleDisplayStatus(schedule)
  const thumb = schedule.content_thumbnail_url || schedule.content_file_url
  const isVideo = schedule.content_type === "video"

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onOpen}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault()
          onOpen()
        }
      }}
      className="group flex cursor-pointer items-center gap-3 rounded-xl border border-border bg-card p-3 transition-colors hover:bg-muted/40"
    >
      {/* Thumbnail */}
      <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-lg bg-muted">
        {thumb ? (
          <Image
            src={thumb || "/placeholder.svg"}
            alt={schedule.content_name || "Mídia"}
            fill
            className="object-cover"
            crossOrigin="anonymous"
            unoptimized
          />
        ) : (
          <div className="flex h-full items-center justify-center">
            {isVideo ? (
              <Video className="h-5 w-5 text-muted-foreground" />
            ) : (
              <ImageIcon className="h-5 w-5 text-muted-foreground" />
            )}
          </div>
        )}
      </div>

      {/* Info */}
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-foreground">
          {schedule.content_name || "Publicação"}
        </p>
        <p className="truncate text-xs text-muted-foreground">
          {schedule.folder_name || "Sem pasta"} · {formatScheduleFrequency(schedule)} ·{" "}
          {formatTimeBR(schedule.execution_time)}
        </p>
        <p className="truncate text-xs text-muted-foreground sm:hidden">
          Próxima: {formatDateTimeBR(schedule.next_execution)}
        </p>
      </div>

      {/* Próxima execução */}
      <div className="hidden shrink-0 text-right sm:block">
        <p className="text-[11px] uppercase tracking-wide text-muted-foreground">Próxima</p>
        <p className="text-xs font-medium text-foreground">
          {formatDateTimeBR(schedule.next_execution)}
        </p>
      </div>

      {/* Status */}
      <Badge variant="outline" className={`shrink-0 ${SCHEDULE_DISPLAY_STATUS_STYLES[status]}`}>
        {SCHEDULE_DISPLAY_STATUS_LABELS[status]}
      </Badge>

      {/* Ações */}
      <div className="hidden shrink-0 items-center gap-0.5 opacity-0 transition-opacity focus-within:opacity-100 group-hover:opacity-100 lg:flex">
        {status !== "finished" && (
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8"
            onClick={(e) => {
              e.stopPropagation()
              onToggle()
            }}
            aria-label={status === "paused" ? "Retomar" : "Pausar"}
          >
            {status === "paused" ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
          </Button>
        )}
        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8"
          onClick={(e) => {
            e.stopPropagation()
            onEdit()
          }}
          aria-label="Editar"
        >
          <Pencil className="h-4 w-4" />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8 text-destructive hover:text-destructive"
          onClick={(e) => {
            e.stopPropagation()
            onDelete()
          }}
          aria-label="Excluir"
        >
          <Trash2 className="h-4 w-4" />
        </Button>
      </div>
    </div>
  )
}
