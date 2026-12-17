// Criptografia dos tokens do TikTok e assinatura do link de conexão. Só roda no servidor.

import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto"

function secret(): string {
  const s = process.env.TIKTOK_TOKEN_KEY || process.env.REPORTS_CRON_SECRET
  if (!s) throw new Error("Falta TIKTOK_TOKEN_KEY (ou REPORTS_CRON_SECRET) no servidor.")
  return s
}

const key = () => createHash("sha256").update(`tiktok-tokens:${secret()}`).digest()

/** AES-256-GCM. Formato: iv.tag.dados (base64url). */
export function encryptToken(plain: string): string {
  const iv = randomBytes(12)
  const cipher = createCipheriv("aes-256-gcm", key(), iv)
  const data = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()])
  return [iv, cipher.getAuthTag(), data].map((b) => b.toString("base64url")).join(".")
}

export function decryptToken(value: string): string {
  const [iv, tag, data] = value.split(".").map((p) => Buffer.from(p, "base64url"))
  if (!iv || !tag || !data) throw new Error("Token do TikTok guardado em formato inválido. Conecte a conta de novo.")
  const decipher = createDecipheriv("aes-256-gcm", key(), iv)
  decipher.setAuthTag(tag)
  try {
    return Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8")
  } catch {
    throw new Error("Não consegui ler o token do TikTok (a chave do servidor mudou). Conecte a conta de novo.")
  }
}

// ── link de conexão e "state" do OAuth: client_id + validade, assinados ──────────────────────────

const sign = (purpose: string, payload: string) =>
  createHmac("sha256", secret()).update(`${purpose}:${payload}`).digest("base64url")

export function signedToken(purpose: "connect" | "state", clientId: string, ttlMs: number, now = Date.now()): string {
  const payload = `${clientId}.${now + ttlMs}`
  return `${payload}.${sign(purpose, payload)}`
}

/** Devolve o client_id se a assinatura estiver certa e dentro do prazo. */
export function verifySignedToken(purpose: "connect" | "state", token: string | null, now = Date.now()): string | null {
  if (!token) return null
  const parts = token.split(".")
  if (parts.length !== 3) return null
  const [clientId, expires, signature] = parts
  let expected: string
  try {
    expected = sign(purpose, `${clientId}.${expires}`)
  } catch {
    return null // sem chave no servidor nenhum link vale
  }
  const a = Buffer.from(signature)
  const b = Buffer.from(expected)
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null
  return Number(expires) > now ? clientId : null
}
