import { notFound } from 'next/navigation'
import { Inter_Tight } from 'next/font/google'
import { getClientPortalData, type LinkProduction } from '@/lib/data/approval'
import { ApprovalClient } from '../../[token]/approval-client'

export const dynamic = 'force-dynamic'

const interTight = Inter_Tight({ subsets: ['latin'] })

export default async function ClientApprovalPortalPage({
  params,
}: {
  params: Promise<{ clientId: string }>
}) {
  const { clientId } = await params
  const data = await getClientPortalData(clientId)

  if (!data) {
    notFound()
  }

  // Mesma tela do link de aprovação; o último ajuste pedido marca o que voltou editado
  const productions: LinkProduction[] = data.productions.map((p) => ({
    ...p,
    post_date: p.post_date_raw || '',
    adjustment: p.adjustments[0]?.comment ?? null,
    approved_by: p.approved_by,
  }))

  return (
    <div className={interTight.className}>
      <ApprovalClient productions={productions} clientId={data.clientId} clientLabel={data.clientName} />
    </div>
  )
}
