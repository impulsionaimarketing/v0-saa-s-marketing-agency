'use client'

import { useCallback, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { format, isSameDay } from 'date-fns'
import { Check, ChevronRight, Image as ImageIcon, Video } from 'lucide-react'
import { toast } from 'sonner'
import { SectionTitle, StatusTag, SummaryStrip } from '@/components/shared/screen-kit'
import { Skeleton } from '@/components/ui/skeleton'
import { getDemands, updateDemandStatus, type Demand } from '@/lib/data/demands'
import { getProductions, type Production } from '@/lib/data/productions'
import { getPublications, type Publication } from '@/lib/data/publications'
import { isPastDay, parseDay, withTime } from '@/lib/day'
import { presetDemandFilters } from '@/lib/demand-filters'
import { useAuth } from '@/lib/hooks/use-auth'
import { useModuleAccess } from '@/lib/hooks/use-module-access'
import { cn } from '@/lib/utils'

const MAX_ROWS = 6
const WAITING_CLIENT = 'Aprovação do Cliente'

const isOpen = (demand: Demand) => demand.status === 'A Fazer' || demand.status === 'Em Produção'
const isLate = (demand: Demand) => !!demand.deadline && isPastDay(demand.deadline)
const isToday = (demand: Demand) => !!demand.deadline && isSameDay(parseDay(demand.deadline), new Date())

function Empty({ children }: { children: string }) {
  return <p className="py-4 text-sm text-muted-foreground">{children}</p>
}

/** O que precisa de atenção hoje: tarefas, conteúdos parados no cliente e posts do dia */
export function TodayPanel() {
  const router = useRouter()
  const { user, loading: loadingUser } = useAuth()
  const demandsAccess = useModuleAccess('demandas')
  const productionsAccess = useModuleAccess('producoes')
  const [demands, setDemands] = useState<Demand[] | null>(null)
  const [productions, setProductions] = useState<Production[] | null>(null)
  const [publications, setPublications] = useState<Publication[]>([])

  const seesDemands = demandsAccess.canView && !demandsAccess.isBlocked
  const seesProductions = productionsAccess.canView && !productionsAccess.isBlocked

  const loadDemands = useCallback(async () => {
    setDemands(await getDemands({ current_user_id: user?.id, current_user_role: user?.role }).catch(() => []))
  }, [user])

  useEffect(() => {
    if (!loadingUser && seesDemands) loadDemands()
  }, [loadingUser, seesDemands, loadDemands])

  useEffect(() => {
    if (loadingUser || !seesProductions) return
    getProductions({ current_user_id: user?.id, current_user_role: user?.role }).then(setProductions).catch(() => setProductions([]))
    getPublications().then((result) => setPublications(result.items)).catch(() => {})
  }, [loadingUser, seesProductions, user])

  const setStatus = async (demand: Demand, status: Demand['status']) => {
    setDemands((prev) => prev?.map((d) => (d.id === demand.id ? { ...d, status } : d)) ?? prev)
    try {
      await updateDemandStatus(demand.id, status)
      return true
    } catch {
      toast.error('Não consegui salvar. Tente de novo.')
      loadDemands()
      return false
    }
  }

  const finish = async (demand: Demand) => {
    const previous = demand.status
    if (await setStatus(demand, 'Publicado')) {
      toast.success('Tarefa feita', { action: { label: 'Desfazer', onClick: () => setStatus(demand, previous) } })
    }
  }

  const goToDemands = (filters: Parameters<typeof presetDemandFilters>[0]) => {
    presetDemandFilters(filters)
    router.push('/demandas')
  }

  if (!seesDemands && !seesProductions) return null
  if ((seesDemands && !demands) || (seesProductions && !productions)) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-20 w-full rounded-2xl" />
        <Skeleton className="h-64 w-full rounded-2xl" />
      </div>
    )
  }

  const open = (demands ?? []).filter(isOpen)
  const late = open.filter(isLate)
  const today = open.filter(isToday)
  const now = [...late, ...today].sort((a, b) => parseDay(a.deadline!).getTime() - parseDay(b.deadline!).getTime())
  const waiting = (productions ?? []).filter((p) => p.status === WAITING_CLIENT)
  const posts = publications.filter((p) => p.scheduled_at && isSameDay(new Date(p.scheduled_at), new Date()))
  const todayKey = format(new Date(), 'yyyy-MM-dd')

  return (
    <div className="space-y-6">
      <SummaryStrip
        columns={3}
        items={[
          { label: late.length === 1 ? 'atrasada' : 'atrasadas', value: late.length, tone: late.length ? 'danger' : 'neutral', onClick: seesDemands ? () => goToDemands({ statusFilter: 'atrasado' }) : undefined },
          { label: 'para hoje', value: today.length, onClick: seesDemands ? () => goToDemands({ dateFrom: `${todayKey}T00:00`, dateTo: `${todayKey}T23:59` }) : undefined },
          { label: 'com o cliente', value: waiting.length, onClick: seesProductions ? () => router.push('/producao') : undefined },
        ]}
      />

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2 lg:gap-8">
        {seesDemands && (
          <section>
            <SectionTitle aside={now.length || undefined}>Fazer agora</SectionTitle>
            {now.length === 0 ? (
              <Empty>Nada atrasado nem para hoje.</Empty>
            ) : (
              <ul className="divide-y divide-border">
                {now.slice(0, MAX_ROWS).map((demand) => (
                  <li key={demand.id} className="flex min-h-16 items-center gap-1 py-2">
                    <button
                      type="button"
                      aria-label={`Marcar "${demand.name}" como feita`}
                      onClick={() => finish(demand)}
                      className="group -ml-2.5 flex h-11 w-11 shrink-0 items-center justify-center"
                    >
                      <span className="flex h-6 w-6 items-center justify-center rounded-full border-2 border-muted-foreground text-transparent transition-colors group-hover:border-success group-hover:text-success">
                        <Check className="h-3.5 w-3.5" />
                      </span>
                    </button>
                    <button type="button" onClick={() => goToDemands({ searchQuery: demand.name })} className="min-w-0 flex-1 text-left">
                      <span className="line-clamp-2 font-semibold leading-snug">{demand.name}</span>
                      <span className="block truncate text-sm text-muted-foreground">{demand.client_name || 'Sem cliente'}</span>
                    </button>
                    <StatusTag tone={isLate(demand) ? 'danger' : 'warning'}>
                      {withTime(isLate(demand) ? format(parseDay(demand.deadline!), 'dd/MM') : 'Hoje', demand.deadline)}
                    </StatusTag>
                  </li>
                ))}
              </ul>
            )}
            <button
              type="button"
              onClick={() => goToDemands({ groupBy: 'agenda' })}
              className="mt-2 flex min-h-11 items-center gap-1 text-sm font-semibold text-muted-foreground hover:text-foreground"
            >
              {now.length > MAX_ROWS ? `Ver todas as ${now.length}` : 'Ver próximas tarefas'} <ChevronRight className="h-4 w-4" />
            </button>
          </section>
        )}

        {seesProductions && (
          <div className="space-y-6">
            <section>
              <SectionTitle aside={waiting.length || undefined}>Esperando o cliente</SectionTitle>
              {waiting.length === 0 ? (
                <Empty>Nenhum conteúdo parado em aprovação.</Empty>
              ) : (
                <ul className="divide-y divide-border">
                  {waiting.slice(0, 5).map((production) => {
                    const Icon = production.type === 'Vídeo' ? Video : ImageIcon
                    const file = production.files?.[0]
                    const thumb = production.cover_url || (file?.file_type?.startsWith('image/') ? file.url : null)
                    return (
                      <li key={production.id}>
                        <Link href="/producao" className="flex min-h-16 items-center gap-3 py-2">
                          <span className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-secondary text-muted-foreground">
                            {thumb ? <img src={thumb} alt="" loading="lazy" className="h-full w-full object-cover" /> : <Icon className="h-5 w-5" />}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="line-clamp-2 font-semibold leading-snug">{production.title || 'Sem título'}</span>
                            <span className="block truncate text-sm text-muted-foreground">
                              {production.client_name || 'Cliente'}, {production.type}
                            </span>
                          </span>
                          <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                        </Link>
                      </li>
                    )
                  })}
                </ul>
              )}
              {waiting.length > 5 && (
                <Link href="/producao" className="mt-2 flex min-h-11 items-center gap-1 text-sm font-semibold text-muted-foreground hover:text-foreground">
                  Ver todos os {waiting.length} <ChevronRight className="h-4 w-4" />
                </Link>
              )}
            </section>

            <section>
              <SectionTitle aside={posts.length || undefined}>Sai hoje</SectionTitle>
              {posts.length === 0 ? (
                <Empty>Nenhuma publicação marcada para hoje.</Empty>
              ) : (
                <ul className="divide-y divide-border">
                  {posts.map((post) => (
                    <li key={post.id}>
                      <Link href="/publicacoes" className="flex min-h-16 items-center gap-3 py-2">
                        <span className="min-w-0 flex-1">
                          <span className="line-clamp-2 font-semibold leading-snug">{post.title}</span>
                          <span className="block truncate text-sm text-muted-foreground">{post.client_name || 'Sem cliente'}</span>
                        </span>
                        <StatusTag
                          tone={post.status === 'publicada' ? 'success' : post.status === 'falhou' ? 'danger' : 'neutral'}
                          className={cn(post.status !== 'publicada' && post.status !== 'falhou' && 'text-foreground')}
                        >
                          {format(new Date(post.scheduled_at!), 'HH:mm')}
                          {post.status === 'publicada' && ', no ar'}
                          {post.status === 'falhou' && ', falhou'}
                        </StatusTag>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        )}
      </div>
    </div>
  )
}
