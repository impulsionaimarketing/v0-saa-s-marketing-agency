'use client'

import { Copy, ExternalLink, MessageCircle } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'

export type ApprovalLinkInfo = { url: string; count: number; clientName: string }

export function ApprovalLinkDialog({ info, onClose }: { info: ApprovalLinkInfo | null; onClose: () => void }) {
  if (!info) return null

  const many = info.count > 1
  const message = `Olá! ${many ? `Os ${info.count} conteúdos estão prontos` : 'O conteúdo está pronto'} para sua aprovação: ${info.url}`

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(info.url)
      toast.success('Link copiado!')
    } catch {
      toast.error('Não foi possível copiar. Selecione o link e copie.')
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Link de aprovação pronto</DialogTitle>
          <DialogDescription>
            {info.count} {many ? 'conteúdos' : 'conteúdo'}
            {info.clientName ? ` de ${info.clientName}` : ''}. Vale por 30 dias.
          </DialogDescription>
        </DialogHeader>
        <Input readOnly value={info.url} onFocus={(e) => e.target.select()} aria-label="Link de aprovação" />
        <div className="flex flex-col gap-2">
          <Button className="gap-2" onClick={copy}>
            <Copy className="h-4 w-4" />
            Copiar link
          </Button>
          <Button variant="outline" className="gap-2" asChild>
            <a href={`https://wa.me/?text=${encodeURIComponent(message)}`} target="_blank" rel="noopener noreferrer">
              <MessageCircle className="h-4 w-4" />
              Enviar no WhatsApp
            </a>
          </Button>
          <Button variant="ghost" className="gap-2" asChild>
            <a href={info.url} target="_blank" rel="noopener noreferrer">
              <ExternalLink className="h-4 w-4" />
              Ver como o cliente
            </a>
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
