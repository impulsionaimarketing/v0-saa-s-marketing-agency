import { ProtectedRoute } from '@/components/auth/protected-route'
import { PomodoroTab } from '@/components/pomodoro/pomodoro-tab'

// Ferramenta pessoal, sem dados da agência: aberta para toda a equipe
export default function PomodoroPage() {
  return (
    <ProtectedRoute>
      <PomodoroTab />
    </ProtectedRoute>
  )
}
