import { notFound } from 'next/navigation'
import { Inter_Tight } from 'next/font/google'
import { getApprovalByToken } from '@/lib/data/approval'
import { ApprovalClient } from './approval-client'

export const dynamic = 'force-dynamic'

const interTight = Inter_Tight({ subsets: ['latin'] })

export default async function PublicApprovalPage({
  params,
}: {
  params: Promise<{ token: string }>
}) {
  const { token } = await params
  const data = await getApprovalByToken(token)

  if (data.state === 'invalid') {
    notFound()
  }

  if (data.state === 'expired') {
    return (
      <main className={`${interTight.className} flex min-h-screen flex-col items-center justify-center bg-[#111] px-8 text-center text-white`}>
        <h1 className="text-2xl font-bold">Este link expirou</h1>
        <p className="mt-3 max-w-xs text-sm text-neutral-300">Peça um link novo à equipe da Impulsionaí Marketing.</p>
      </main>
    )
  }

  return (
    <div className={interTight.className}>
      <ApprovalClient productions={data.productions} token={token} />
    </div>
  )
}
