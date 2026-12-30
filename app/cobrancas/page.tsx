import { Suspense } from 'react'
import { AppShell } from '@/components/layout/app-shell'
import { ModuleAccessWrapper } from '@/components/auth/module-access-wrapper'
import { ProtectedRoute } from '@/components/auth/protected-route'
import { CobrancasContent } from '@/components/payments/cobrancas-content'

export default function CobrancasPage() {
  return (
    <ProtectedRoute>
      <ModuleAccessWrapper moduleName="cobrancas" moduleDisplayName="Cobranças">
        <AppShell>
          <Suspense fallback={<div>Carregando...</div>}>
            <CobrancasContent />
          </Suspense>
        </AppShell>
      </ModuleAccessWrapper>
    </ProtectedRoute>
  )
}
