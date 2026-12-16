import { NextRequest, NextResponse } from 'next/server'
import { getPresignedUploadUrl } from '@/lib/storage'

export const dynamic = 'force-dynamic'

// URL pré-assinada para o navegador enviar a mídia do Story direto ao MinIO.
export async function POST(req: NextRequest): Promise<NextResponse> {
  try {
    const { searchParams } = new URL(req.url)
    const filename = searchParams.get('filename')
    const contentType = searchParams.get('contentType') || 'application/octet-stream'
    if (!filename) {
      return NextResponse.json({ error: 'filename é obrigatório' }, { status: 400 })
    }
    const { uploadUrl, url } = await getPresignedUploadUrl(contentType, filename, 'stories')
    return NextResponse.json({ uploadUrl, url })
  } catch (error) {
    console.error('[stories/upload-token] Erro:', error)
    return NextResponse.json({ error: String(error) }, { status: 400 })
  }
}
