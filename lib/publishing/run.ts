// Liga o passo a passo (engine.ts) ao banco e ao n8n. Só roda no servidor.
// O site não guarda token do Meta: as chamadas passam pelo fluxo "Instagram - publicar" do n8n.

import { createClient } from "@/lib/supabase/server"
import { followUpStory, isStoryCancelled } from "./story-queue"
import { advancePublication, signatureMatches, type EnginePublication, type Graph, type Patch } from "./engine"
import { advanceTikTok } from "./tiktok"
import { getTikTokAccess, tiktokApi } from "./tiktok-client"

const GRAPH_WEBHOOK = "https://n8n.impulsionaimarketing.com.br/webhook/instagram/graph"
const LOCK_MS = 3 * 60 * 1000
const MAX_DELAY_MS = 12 * 3600 * 1000

export function publishingSecret(): string {
  const secret = process.env.REPORTS_CRON_SECRET
  if (!secret) throw new Error("REPORTS_CRON_SECRET não está configurado no servidor.")
  return secret
}

// Segundo fluxo do n8n, com outra credencial do Facebook (outro app/token). Opcional:
// sem ele no ar (404), tudo segue só pelo primeiro.
const GRAPH_WEBHOOK_2 = "https://n8n.impulsionaimarketing.com.br/webhook/instagram/graph-2"

// Limites de uso do Meta: mudar de credencial não resolve, só esperar
const NO_FALLBACK_CODES = new Set([4, 17, 32, 341, 368, 613])

async function callWebhook(url: string, method: string, path: string, params: Record<string, unknown>) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-cron-secret": publishingSecret() },
    body: JSON.stringify({ method, path, params }),
    signal: AbortSignal.timeout(45000),
    cache: "no-store",
  })
  return res
}

async function readBody(res: Response) {
  if (res.status === 404) throw new Error('O fluxo "Instagram - publicar" não está ativo no n8n.')
  if (res.status === 401) throw new Error("O segredo do fluxo no n8n é diferente do REPORTS_CRON_SECRET da Vercel.")
  if (!res.ok) throw new Error(`O n8n respondeu ${res.status}.`)
  return res.json()
}

const metaMessage = (body: any) => body.error.error_user_msg || body.error.message || "Erro do Meta"

async function viaSecond(method: string, path: string, params: Record<string, unknown>) {
  try {
    const res = await callWebhook(process.env.INSTAGRAM_PUBLISH_WEBHOOK_URL_2 || GRAPH_WEBHOOK_2, method, path, params)
    if (!res.ok) return null
    const second = await res.json()
    return second?.error ? null : second
  } catch {
    return null // segundo fluxo fora do ar: vale o erro do primeiro
  }
}

export const graphViaN8n: Graph = async (method, path, params) => {
  // Se um caminho não publicar, vai pelo outro. Em POST só repete quando o Meta respondeu
  // com erro explícito (nada foi criado); numa queda ou demora o envio pode ter saído e
  // repetir publicaria em dobro.
  let first: any
  try {
    first = await readBody(await callWebhook(process.env.INSTAGRAM_PUBLISH_WEBHOOK_URL || GRAPH_WEBHOOK, method, path, params))
  } catch (e) {
    if (method === "GET") {
      const second = await viaSecond(method, path, params)
      if (second) return second
    }
    throw e
  }
  if (!first?.error) return first

  // Limite de requisições: repetir por outro caminho não ajuda
  if (!NO_FALLBACK_CODES.has(Number(first.error.code))) {
    const second = await viaSecond(method, path, params)
    if (second) return second
  }
  throw new Error(metaMessage(first))
}

export interface TickResult {
  published: number
  processing: number
  failed: number
}

/** Processa o que está na hora. Com `onlyId`, só aquela publicação. */
export async function runPublishingTick(onlyId?: string): Promise<TickResult> {
  const secret = publishingSecret()
  const supabase = await createClient()
  const result: TickResult = { published: 0, processing: 0, failed: 0 }

  let query = supabase
    .from("publications")
    .select("*")
    .in("status", ["agendada", "publicando"])
    .lte("scheduled_at", new Date().toISOString())
    .order("scheduled_at", { ascending: true })
    .limit(10)
  if (onlyId) query = query.eq("id", onlyId)
  const { data, error } = await query
  if (error) throw new Error(error.message)

  const startedAt = Date.now()
  for (const row of (data || []) as any[]) {
    if (Date.now() - startedAt > 40000) break // o resto fica para a próxima rodada

    const p: EnginePublication = { ...row, media: Array.isArray(row.media) ? row.media : [] }
    const lockedUntil = row.publish_state?.lock_until
    if (lockedUntil && new Date(lockedUntil).getTime() > Date.now()) continue

    // Story de um agendamento pausado ou excluído não sai
    if (row.status === "agendada" && (await isStoryCancelled(row))) {
      await supabase.from("publications").delete().eq("id", row.id).eq("status", "agendada")
      continue
    }

    // Trava: só uma rodada ganha a linha (a condição em updated_at falha para as outras)
    let claim = supabase
      .from("publications")
      .update({
        publish_state: { ...(row.publish_state || {}), lock_until: new Date(Date.now() + LOCK_MS).toISOString() },
        updated_at: new Date().toISOString(),
      })
      .eq("id", row.id)
      .eq("status", row.status)
    claim = row.updated_at ? claim.eq("updated_at", row.updated_at) : claim.is("updated_at", null)
    const claimed = await claim.select("id")
    if (claimed.error) throw new Error(claimed.error.message)
    if (!claimed.data?.length) continue

    const save = async (patch: Patch) => {
      const { error } = await supabase
        .from("publications")
        .update({ ...patch, updated_at: new Date().toISOString() })
        .eq("id", row.id)
      if (error) throw new Error(error.message)
    }

    let refusal: string | null = null
    let trusted = true
    if (!signatureMatches(p, row.signature, secret)) {
      trusted = false
      refusal = "Agendamento não reconhecido. Abra a publicação, confira e agende de novo."
    } else if (row.status === "agendada" && Date.now() - new Date(row.scheduled_at).getTime() > MAX_DELAY_MS) {
      refusal = "O horário passou há mais de 12 horas. Escolha uma nova data."
    }
    if (refusal) {
      await save({ status: "falhou", publish_state: null, error_message: refusal })
      if (trusted) await followUpStory(row)
      result.failed++
      continue
    }

    // guarda a trava junto de cada avanço, e solta no fim
    let state = p.publish_state
    const lock_until = new Date(Date.now() + LOCK_MS).toISOString()
    const saveLocked = async (patch: Patch) => {
      if (patch.publish_state) {
        state = patch.publish_state
        await save({ ...patch, publish_state: { ...patch.publish_state, lock_until } })
      } else await save(patch)
    }
    let outcome: "published" | "processing" | "failed"
    if (row.platform === "tiktok") {
      let username: string | null = null
      outcome = await advanceTikTok(
        p,
        {
          api: tiktokApi,
          accessToken: async () => {
            const access = await getTikTokAccess(row.tiktok_account_id)
            username = access.username
            return access.accessToken
          },
          get username() { return username },
        },
        saveLocked,
      )
    } else {
      outcome = await advancePublication(p, graphViaN8n, saveLocked)
    }
    if (outcome === "processing") await save({ status: "publicando", publish_state: { ...(state || {}), lock_until: null } })
    if (outcome !== "processing") await followUpStory(row)
    result[outcome]++
  }
  return result
}
