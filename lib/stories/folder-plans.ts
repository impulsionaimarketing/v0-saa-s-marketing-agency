import type { StoryAutomation, StoryContent, StoryFolder } from "@/lib/types/stories"
import { getFolderAutomationStatus, type FolderAutomationStatus } from "@/lib/utils/schedule-display"

/** Envio automático de uma pasta, como aparece em Agendamentos e no Calendário. */
export interface FolderPlan {
  folder: StoryFolder
  automation: StoryAutomation
  status: FolderAutomationStatus
  /** Quantos stories saem de cada vez */
  perSend: number
  /** Próximo envio; null quando está pausada ou não há nada para enviar */
  next: Date | null
}

// Mesma regra da fila: o Instagram só aceita vídeo e JPG
const sendable = (c: StoryContent) => c.type === "video" || /\.jpe?g(\?|$)/i.test(c.file_url || "")

export function buildFolderPlans(
  folders: StoryFolder[],
  automations: StoryAutomation[],
  contents: StoryContent[],
): FolderPlan[] {
  return automations.flatMap((automation) => {
    const folder = folders.find((f) => f.id === automation.folder_id)
    if (!folder) return []
    const active = contents.filter((c) => c.folder_id === folder.id && c.is_active)
    const usable = active.filter(sendable).length
    const status = getFolderAutomationStatus(automation, active.length)
    const next = automation.next_execution ? new Date(automation.next_execution) : null
    return [{
      folder,
      automation,
      status,
      perSend: Math.min(automation.daily_limit || 1, usable),
      next: status === "active" && usable > 0 && next && !Number.isNaN(next.getTime()) ? next : null,
    }]
  })
}

const dayNumber = (d: Date) => Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000)

/** A pasta publica neste dia? Só do próximo envio em diante. */
export function folderSendsOn({ automation, next }: FolderPlan, day: Date): boolean {
  if (!next) return false
  const diff = dayNumber(day) - dayNumber(next)
  if (diff < 0) return false
  if (automation.frequency_type === "interval") return diff % Math.max(automation.frequency_value || 1, 1) === 0
  if (automation.frequency_type === "weekdays") return (automation.weekdays || []).includes(day.getDay())
  return true
}
