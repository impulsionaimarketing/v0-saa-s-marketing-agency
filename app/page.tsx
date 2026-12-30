import { Suspense } from 'react'
import { ProtectedRoute } from '@/components/auth/protected-route'
import { AppShell } from '@/components/layout/app-shell'
import { StatsCards } from '@/components/dashboard/stats-cards'
import { TodayPanel } from '@/components/dashboard/today-panel'
import { AlertsList } from '@/components/dashboard/alerts-list'
import { Card, CardContent } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'

function StatsCardsSkeleton() {
  return <Skeleton className="h-32 w-full rounded-2xl lg:h-16" />
}

function AlertsListSkeleton() {
  return (
    <Card className="bg-card border-border">
      <CardContent className="p-6">
        <Skeleton className="h-6 w-40 mb-2" />
        <Skeleton className="h-4 w-56 mb-4" />
        <div className="space-y-4">
          {[...Array(3)].map((_, i) => (
            <Skeleton key={i} className="h-24 w-full" />
          ))}
        </div>
      </CardContent>
    </Card>
  )
}

export default function DashboardPage() {
  return (
    <ProtectedRoute>
      <AppShell>
        <div className="space-y-6">
          {/* Page header */}
          <div>
            <h1 className="text-2xl font-bold">Dashboard</h1>
            <p className="hidden text-muted-foreground sm:block">O que precisa de você hoje e a visão geral da agência</p>
          </div>

          <TodayPanel />

          {/* Stats cards */}
          <Suspense fallback={<StatsCardsSkeleton />}>
            <StatsCards />
          </Suspense>

          {/* Alerts */}
        <Suspense fallback={<AlertsListSkeleton />}>
          <AlertsList />
        </Suspense>
      </div>
      </AppShell>
    </ProtectedRoute>
  )
}
