import { Suspense } from 'react'
import { ModuleAccessWrapper } from '@/components/auth/module-access-wrapper'
import { ProtectedRoute } from '@/components/auth/protected-route'
import { AppShell } from '@/components/layout/app-shell'
import { CalendarContent } from '@/components/calendar/calendar-content'

// Calendário não tem permissão própria no cadastro: segue a de Demandas
export default function CalendarioPage() {
  return (
    <ProtectedRoute>
      <ModuleAccessWrapper moduleName="demandas" moduleDisplayName="Calendário">
        <AppShell>
          <Suspense fallback={<div className="p-6">Carregando...</div>}>
            <CalendarContent />
          </Suspense>
        </AppShell>
      </ModuleAccessWrapper>
    </ProtectedRoute>
  )
}
