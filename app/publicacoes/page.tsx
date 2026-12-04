import { Suspense } from 'react'
import { ProtectedRoute } from '@/components/auth/protected-route'
import { AppShell } from '@/components/layout/app-shell'
import { PublicationsContent } from '@/components/publications/publications-content'

// "Publicar agora" conversa com o Instagram e pode passar de 10s
export const maxDuration = 60

export default function PublicacoesPage() {
  return (
    <ProtectedRoute>
      <AppShell>
        <Suspense fallback={<div className="p-6">Carregando...</div>}>
          <PublicationsContent />
        </Suspense>
      </AppShell>
    </ProtectedRoute>
  )
}
