import { NextResponse, type NextRequest } from "next/server"
import { runPublishingTick } from "@/lib/publishing/run"

export const dynamic = "force-dynamic"
export const maxDuration = 60

// Chamado pelo n8n a cada 2 minutos: publica o que está na hora.
// Header obrigatório: x-cron-secret: <REPORTS_CRON_SECRET>
export async function POST(request: NextRequest) {
  const secret = process.env.REPORTS_CRON_SECRET
  if (!secret || request.headers.get("x-cron-secret") !== secret) {
    return NextResponse.json({ error: "Não autorizado" }, { status: 401 })
  }
  try {
    return NextResponse.json(await runPublishingTick())
  } catch (error: any) {
    console.error("[publications/tick]", error)
    return NextResponse.json({ error: String(error?.message || error) }, { status: 500 })
  }
}
