"use client"

import { useEffect, useMemo, useState } from "react"
import { ProtectedRoute } from "@/components/auth/protected-route"
import { ModuleAccessWrapper } from "@/components/auth/module-access-wrapper"
import { AppShell } from "@/components/layout/app-shell"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Images, CalendarClock, CalendarDays } from "lucide-react"
import { useStories } from "@/lib/hooks/use-stories"
import { useAuth } from "@/lib/hooks/use-auth"
import { ContentsTab } from "@/components/stories/contents-tab"
import { SchedulesTab } from "@/components/stories/schedules-tab"
import { CalendarTab } from "@/components/stories/calendar-tab"
import { InstagramImportModal } from "@/components/stories/instagram-import-modal"
import { ScheduleFolderDialog } from "@/components/stories/schedule-folder-dialog"
import { buildFolderPlans, type FolderPlan } from "@/lib/stories/folder-plans"
import type { InstagramAccount } from "@/lib/data/clients"

interface Company {
  id: string
  name: string
  instagram_accounts?: InstagramAccount[] | null
}

// A coluna instagram_accounts pode chegar como array (jsonb) ou como string JSON (text).
// Normaliza para sempre retornar uma lista de contas válidas.
function parseInstagramAccounts(raw: unknown): InstagramAccount[] {
  let value = raw
  if (typeof value === "string") {
    try {
      value = JSON.parse(value)
    } catch {
      return []
    }
  }
  if (!Array.isArray(value)) return []
  return value
    .filter((acc): acc is InstagramAccount => !!acc && typeof acc === "object")
    .map((acc: any) => ({
      username: acc.username ?? "",
      account_id: acc.account_id ?? "",
    }))
}

export default function StoriesAutomaticosPage() {
  const { user } = useAuth()
  const [companies, setCompanies] = useState<Company[]>([])
  const [companyId, setCompanyId] = useState<string | null>(null)
  const [instagramOpen, setInstagramOpen] = useState(false)

  // Carrega empresas (clientes)
  useEffect(() => {
    const load = async () => {
      try {
        const res = await fetch("/api/clients/search?name=")
        if (res.ok) {
          const data = await res.json()
          const list: Company[] = Array.isArray(data)
            ? data.map((c: any) => ({
                id: c.id,
                name: c.name,
                instagram_accounts: parseInstagramAccounts(c.instagram_accounts),
              }))
            : []
          setCompanies(list)
          if (list.length > 0) setCompanyId((prev) => prev ?? list[0].id)
        }
      } catch (err) {
        console.error("[v0] Error loading companies:", err)
      }
    }
    load()
  }, [])

  const {
    contents,
    folders,
    automations,
    schedules,
    loading,
    uploadContent,
    importInstagramPosts,
    updateContent,
    deleteContent,
    deleteContents,
    moveContents,
    reorderContents,
    createSchedulesBatch,
    createFolder,
    renameFolder,
    deleteFolder,
    saveFolderAutomation,
    removeFolderAutomation,
    updateSchedule,
    scheduleAction,
    deleteSchedule,
  } = useStories(companyId)

  // Envios das pastas, para Agendamentos e Calendário
  const folderPlans = useMemo(
    () => buildFolderPlans(folders, automations, contents),
    [folders, automations, contents],
  )
  const [openPlan, setOpenPlan] = useState<FolderPlan | null>(null)

  return (
    <ProtectedRoute>
      <ModuleAccessWrapper moduleName="stories_automaticos" moduleDisplayName="Stories Automáticos">
        <AppShell>
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <h1 className="shrink-0 text-xl font-bold text-foreground sm:text-2xl">Stories Automáticos</h1>
              <Select value={companyId ?? undefined} onValueChange={setCompanyId}>
                <SelectTrigger
                  aria-label="Empresa"
                  className="min-w-0 max-w-64 gap-1.5 rounded-xl border-transparent bg-secondary px-3 font-semibold shadow-none dark:bg-secondary *:data-[slot=select-value]:block *:data-[slot=select-value]:truncate"
                >
                  <SelectValue placeholder="Empresa" />
                </SelectTrigger>
                <SelectContent>
                  {companies.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Abas */}
            <Tabs defaultValue="contents" className="w-full">
              <TabsList className="w-full rounded-xl bg-secondary p-1 sm:w-fit">
                <TabsTrigger value="contents" className="gap-1.5 rounded-lg px-2 font-semibold data-[state=active]:bg-card sm:px-4">
                  <Images className="hidden h-4 w-4 sm:block" />
                  <span>Conteúdos</span>
                </TabsTrigger>
                <TabsTrigger value="schedules" className="gap-1.5 rounded-lg px-2 font-semibold data-[state=active]:bg-card sm:px-4">
                  <CalendarClock className="hidden h-4 w-4 sm:block" />
                  <span>Agendamentos</span>
                </TabsTrigger>
                <TabsTrigger value="calendar" className="gap-1.5 rounded-lg px-2 font-semibold data-[state=active]:bg-card sm:px-4">
                  <CalendarDays className="hidden h-4 w-4 sm:block" />
                  <span>Calendário</span>
                </TabsTrigger>
              </TabsList>

              <TabsContent value="contents" className="mt-1">
                <ContentsTab
                  contents={contents}
                  folders={folders}
                  automations={automations}
                  loading={loading}
                  companies={companies}
                  companyId={companyId}
                  onUpload={uploadContent}
                  onUpdate={updateContent}
                  onDelete={deleteContent}
                  onDeleteMany={deleteContents}
                  onMove={moveContents}
                  onReorder={reorderContents}
                  onSchedule={createSchedulesBatch}
                  onCreateFolder={createFolder}
                  onRenameFolder={renameFolder}
                  onDeleteFolder={deleteFolder}
                  onSaveFolderAutomation={saveFolderAutomation}
                  onRemoveFolderAutomation={removeFolderAutomation}
                  onOpenInstagram={() => setInstagramOpen(true)}
                />
              </TabsContent>

              <TabsContent value="schedules" className="mt-1">
                <SchedulesTab
                  schedules={schedules}
                  folderPlans={folderPlans}
                  onOpenFolder={setOpenPlan}
                  loading={loading}
                  onUpdate={updateSchedule}
                  onAction={scheduleAction}
                  onDelete={deleteSchedule}
                />
              </TabsContent>

              <TabsContent value="calendar" className="mt-1">
                <CalendarTab
                  schedules={schedules}
                  folderPlans={folderPlans}
                  onOpenFolder={setOpenPlan}
                  loading={loading}
                  onUpdate={updateSchedule}
                  onAction={scheduleAction}
                  onDelete={deleteSchedule}
                />
              </TabsContent>
            </Tabs>
          </div>

          <ScheduleFolderDialog
            open={!!openPlan}
            folder={openPlan?.folder ?? null}
            automation={openPlan?.automation ?? null}
            instagramAccounts={companies.find((c) => c.id === companyId)?.instagram_accounts ?? []}
            onClose={() => setOpenPlan(null)}
            onSave={saveFolderAutomation}
            onRemove={removeFolderAutomation}
          />

          <InstagramImportModal
            companyId={companyId}
            open={instagramOpen}
            onClose={() => setInstagramOpen(false)}
            onImport={importInstagramPosts}
          />
        </AppShell>
      </ModuleAccessWrapper>
    </ProtectedRoute>
  )
}
