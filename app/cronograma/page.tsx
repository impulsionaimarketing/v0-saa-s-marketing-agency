import { Suspense } from 'react'
import { ModuleAccessWrapper } from '@/components/auth/module-access-wrapper'
import { ProtectedRoute } from '@/components/auth/protected-route'
import { AppShell } from '@/components/layout/app-shell'
import { CronogramaContent } from '@/components/cronograma/cronograma-content'

export default function CronogramaPage() {
  return (
    <ProtectedRoute>
      <ModuleAccessWrapper moduleName="cronograma" moduleDisplayName="Cronograma Mensal">
        <AppShell>
          <Suspense fallback={<div>Carregando...</div>}>
            <CronogramaContent />
          </Suspense>
        </AppShell>
      </ModuleAccessWrapper>
    </ProtectedRoute>
  )
}
