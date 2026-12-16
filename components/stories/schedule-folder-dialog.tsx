"use client"

import { useEffect, useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { CalendarClock, ListOrdered, Loader2, Save, Shuffle, Trash2 } from "lucide-react"
import { computeNextExecution } from "@/lib/stories/schedule-utils"
import { toast } from "sonner"
import {
  WEEKDAY_LABELS,
  type StoryAutomation,
  type StoryFolder,
  type StoryPublishMode,
  type StoryFrequencyType,
  type UpsertStoryAutomationInput,
} from "@/lib/types/stories"
import type { InstagramAccount } from "@/lib/data/clients"

export type FolderAutomationConfig = Omit<UpsertStoryAutomationInput, "company_id" | "folder_id">

interface ScheduleFolderDialogProps {
  folder: StoryFolder | null
  automation: StoryAutomation | null
  instagramAccounts: InstagramAccount[]
  open: boolean
  onClose: () => void
  onSave: (folderId: string, config: FolderAutomationConfig) => Promise<unknown>
  onRemove: (folderId: string) => Promise<unknown>
}

export function ScheduleFolderDialog({
  folder,
  automation,
  instagramAccounts,
  open,
  onClose,
  onSave,
  onRemove,
}: ScheduleFolderDialogProps) {
  const [enabled, setEnabled] = useState(true)
  const [instagramAccountId, setInstagramAccountId] = useState<string>("")
  const [publishMode, setPublishMode] = useState<StoryPublishMode>("random")
  const [frequencyType, setFrequencyType] = useState<StoryFrequencyType>("daily")
  const [frequencyValue, setFrequencyValue] = useState(1)
  const [weekdays, setWeekdays] = useState<number[]>([])
  const [executionTime, setExecutionTime] = useState("08:00")
  const [dailyLimit, setDailyLimit] = useState(1)
  const [saving, setSaving] = useState(false)
  const [removing, setRemoving] = useState(false)

  // Apenas contas com ID podem receber publicações (o n8n precisa do account_id).
  const validInstagramAccounts = instagramAccounts.filter((acc) => acc.account_id)

  // Sincroniza os campos com a automação da pasta sempre que o diálogo abre.
  useEffect(() => {
    if (!open) return
    if (automation) {
      setEnabled(automation.enabled)
      setInstagramAccountId(
        automation.instagram_account_id ?? validInstagramAccounts[0]?.account_id ?? "",
      )
      setPublishMode(automation.publish_mode)
      setFrequencyType(automation.frequency_type)
      setFrequencyValue(automation.frequency_value || 1)
      setWeekdays(automation.weekdays || [])
      setExecutionTime((automation.execution_time || "08:00").slice(0, 5))
      setDailyLimit(automation.daily_limit || 1)
    } else {
      // Nova programação: valores padrão sensatos.
      setEnabled(true)
      setInstagramAccountId(validInstagramAccounts[0]?.account_id ?? "")
      setPublishMode("random")
      setFrequencyType("daily")
      setFrequencyValue(1)
      setWeekdays([])
      setExecutionTime("08:00")
      setDailyLimit(1)
    }
  }, [open, automation])

  const handleSave = async () => {
    if (!folder) return
    setSaving(true)
    try {
      await onSave(folder.id, {
        enabled,
        instagram_account_id: instagramAccountId || null,
        publish_mode: publishMode,
        frequency_type: frequencyType,
        frequency_value: frequencyValue,
        weekdays,
        execution_time: executionTime,
        daily_limit: dailyLimit,
      })
      toast.success("Programação da pasta salva.")
      onClose()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Erro ao salvar a programação da pasta.")
    } finally {
      setSaving(false)
    }
  }

  const handleRemove = async () => {
    if (!folder) return
    setRemoving(true)
    try {
      await onRemove(folder.id)
      toast.success("Programação removida.")
      onClose()
    } catch {
      toast.error("Erro ao remover a programação.")
    } finally {
      setRemoving(false)
    }
  }

  // Só para mostrar na tela quando sai o próximo
  const now = new Date()
  // mesma regra da fila: "a cada X dias" conta do último envio
  const lastSent = frequencyType === "interval" ? automation?.last_execution : null
  const next = enabled
    ? computeNextExecution({
        frequency_type: frequencyType === "interval" && !lastSent ? "daily" : frequencyType,
        interval_days: frequencyValue,
        weekdays,
        execution_time: executionTime,
        start_date: new Date((lastSent ? new Date(lastSent) : now).getTime() - 3 * 3600 * 1000).toISOString().slice(0, 10),
        execution_mode: "sequential",
      }, now)
    : null
  const nextLabel = !enabled
    ? "Pausada: nada será publicado."
    : next
      ? `Próximo envio: ${new Date(next).toLocaleString("pt-BR", { weekday: "long", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "America/Bahia" })}`
      : "Escolha ao menos um dia da semana."

  const option = (active: boolean) =>
    `flex flex-col items-center gap-1 rounded-lg border px-2 py-3 text-center text-sm font-medium transition-colors ${
      active ? "border-primary bg-primary/10 text-foreground" : "border-border text-muted-foreground hover:bg-muted/60"
    }`

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Programar pasta</DialogTitle>
          <DialogDescription>
            {folder
              ? `As mídias da pasta "${folder.name}" serão publicadas automaticamente conforme as regras abaixo.`
              : "Configure a publicação automática desta pasta."}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-6 py-2">
          {/* Ativar */}
          <div className="flex items-center justify-between rounded-lg border border-border p-4">
            <div className="pr-4">
              <Label className="text-sm">Automação ativa</Label>
              <p className="text-xs text-muted-foreground">
                Desative para pausar as publicações desta pasta sem perder as regras.
              </p>
            </div>
            <Switch checked={enabled} onCheckedChange={setEnabled} />
          </div>

          {/* Conta do Instagram */}
          <div className="space-y-2">
            <Label>Conta do Instagram</Label>
            {validInstagramAccounts.length > 0 ? (
              <>
                <Select value={instagramAccountId} onValueChange={setInstagramAccountId}>
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Selecione a conta" />
                  </SelectTrigger>
                  <SelectContent>
                    {validInstagramAccounts.map((acc) => (
                      <SelectItem key={acc.account_id} value={acc.account_id}>
                        {acc.username || acc.account_id}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground">
                  Conta em que os stories desta pasta serão publicados.
                </p>
              </>
            ) : (
              <p className="text-xs text-muted-foreground">
                Nenhuma conta de Instagram com ID cadastrada para este cliente. Adicione uma conta
                (com ID) na aba Clientes para poder publicar.
              </p>
            )}
          </div>

          {/* Tipo de publicação */}
          <div className="space-y-2">
            <Label>Ordem das mídias</Label>
            <div className="grid grid-cols-2 gap-2">
              {([
                ["random", "Aleatória", "Sorteia uma a cada envio", Shuffle],
                ["sequential", "Sequencial", "Na ordem da pasta", ListOrdered],
              ] as const).map(([value, title, hint, Icon]) => (
                <button key={value} type="button" aria-pressed={publishMode === value}
                  onClick={() => setPublishMode(value)} className={option(publishMode === value)}>
                  <Icon className={`h-5 w-5 ${publishMode === value ? "text-primary" : ""}`} />
                  {title}
                  <span className="text-xs font-normal text-muted-foreground">{hint}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Frequência */}
          <div className="space-y-2">
            <Label>Frequência</Label>
            <div className="grid grid-cols-3 gap-2">
              {([["daily", "Todo dia"], ["interval", "A cada X dias"], ["weekdays", "Dias da semana"]] as const).map(([value, title]) => (
                <button key={value} type="button" aria-pressed={frequencyType === value}
                  onClick={() => setFrequencyType(value)} className={option(frequencyType === value)}>
                  {title}
                </button>
              ))}
            </div>

            {frequencyType === "interval" && (
              <div className="flex items-center gap-2 pt-2">
                <span className="text-sm text-muted-foreground">A cada</span>
                <Input
                  type="number"
                  min={1}
                  max={30}
                  value={frequencyValue}
                  onChange={(e) => setFrequencyValue(Math.max(1, Number(e.target.value)))}
                  className="w-20"
                />
                <span className="text-sm text-muted-foreground">dia(s)</span>
              </div>
            )}

            {frequencyType === "weekdays" && (
              <div className="pt-2">
                <ToggleGroup
                  type="multiple"
                  value={weekdays.map(String)}
                  onValueChange={(vals) => setWeekdays(vals.map(Number).sort())}
                  className="flex flex-wrap justify-start gap-2"
                >
                  {WEEKDAY_LABELS.map((label, index) => (
                    <ToggleGroupItem
                      key={index}
                      value={String(index)}
                      className="h-9 w-12 border border-border data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"
                    >
                      {label}
                    </ToggleGroupItem>
                  ))}
                </ToggleGroup>
              </div>
            )}
          </div>

          {/* Horário + limite diário */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="folder-execution-time">Horário</Label>
              <Input
                id="folder-execution-time"
                type="time"
                value={executionTime}
                onChange={(e) => setExecutionTime(e.target.value)}
                className="w-full"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="folder-daily-limit">Stories por envio</Label>
              <Input
                id="folder-daily-limit"
                type="number"
                min={1}
                max={10}
                value={dailyLimit}
                onChange={(e) => setDailyLimit(Math.max(1, Number(e.target.value)))}
                className="w-full"
              />
            </div>
          </div>

          <div className="flex items-center gap-2 rounded-lg bg-primary/10 px-3 py-2.5 text-sm">
            <CalendarClock className="h-4 w-4 shrink-0 text-primary" />
            <span>{nextLabel}</span>
          </div>
        </div>

        <DialogFooter className="gap-2 sm:justify-between">
          {automation ? (
            <Button
              variant="outline"
              className="gap-2 text-destructive hover:text-destructive"
              onClick={handleRemove}
              disabled={saving || removing}
            >
              {removing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
              Remover programação
            </Button>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <Button variant="outline" onClick={onClose} disabled={saving || removing}>
              Cancelar
            </Button>
            <Button className="gap-2" onClick={handleSave} disabled={saving || removing}>
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              Salvar
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
