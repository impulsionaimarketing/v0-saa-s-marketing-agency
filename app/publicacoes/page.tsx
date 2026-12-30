import { Suspense } from 'react'
import { ModuleAccessWrapper } from '@/components/auth/module-access-wrapper'
import { ProtectedRoute } from '@/components/auth/protected-route'
import { AppShell } from '@/components/layout/app-shell'
import { PublicationsContent } from '@/components/publications/publications-content'

// "Publicar agora" conversa com o Instagram e pode passar de 10s
export const maxDuration = 60

// Publicações não tem permissão própria no cadastro: segue a de Produção
export default function PublicacoesPage() {
  return (
    <ProtectedRoute>
      <ModuleAccessWrapper moduleName="producoes" moduleDisplayName="Publicações">
        <AppShell>
          <Suspense fallback={<div className="p-6">Carregando...</div>}>
            <PublicationsContent />
          </Suspense>
        </AppShell>
      </ModuleAccessWrapper>
    </ProtectedRoute>
  )
}
