import type { ReactNode } from 'react'
import { ModuleAccessWrapper } from '@/components/auth/module-access-wrapper'
import { ProtectedRoute } from '@/components/auth/protected-route'

// Vale para a lista e para a página de cada cliente
export default function OnboardingLayout({ children }: { children: ReactNode }) {
  return (
    <ProtectedRoute>
      <ModuleAccessWrapper moduleName="onboarding" moduleDisplayName="Onboarding">
        {children}
      </ModuleAccessWrapper>
    </ProtectedRoute>
  )
}
