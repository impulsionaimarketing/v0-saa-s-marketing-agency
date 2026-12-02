import { Suspense } from 'react'
import { ProtectedRoute } from '@/components/auth/protected-route'
import { AppShell } from '@/components/layout/app-shell'
import { CalendarContent } from '@/components/calendar/calendar-content'

export default function CalendarioPage() {
  return (
    <ProtectedRoute>
      <AppShell>
        <Suspense fallback={<div className="p-6">Carregando...</div>}>
          <CalendarContent />
        </Suspense>
      </AppShell>
    </ProtectedRoute>
  )
}
