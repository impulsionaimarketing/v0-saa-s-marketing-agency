import { NextResponse, type NextRequest } from "next/server"
import { runPublishingTick } from "@/lib/publishing/run"
import { runTaskReminders } from "@/lib/task-reminders"

export const dynamic = "force-dynamic"
export const maxDuration = 60

// Chamado pelo n8n a cada 2 minutos: publica o que está na hora e avisa das tarefas
// (resumo das 7h e horário marcado). Um não atrapalha o outro se falhar.
// Header obrigatório: x-cron-secret: <REPORTS_CRON_SECRET>
export async function POST(request: NextRequest) {
  const secret = process.env.REPORTS_CRON_SECRET
  if (!secret || request.headers.get("x-cron-secret") !== secret) {
    return NextResponse.json({ error: "Não autorizado" }, { status: 401 })
  }
  const [publishing, reminders] = await Promise.allSettled([runPublishingTick(), runTaskReminders()])
  if (reminders.status === "rejected") console.error("[publications/tick] avisos de tarefas:", reminders.reason)
  if (publishing.status === "rejected") {
    const error = publishing.reason
    console.error("[publications/tick]", error)
    return NextResponse.json({ error: String(error?.message || error) }, { status: 500 })
  }
  return NextResponse.json(publishing.value)
}
