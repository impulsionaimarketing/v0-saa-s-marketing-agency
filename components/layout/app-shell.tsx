'use client'

import { NotificationBanner } from '@/components/notifications/notification-banner'
import React from "react"

import { useCallback, useState, createContext, useContext } from 'react'
import { Sidebar } from './sidebar'
import { Topbar } from './topbar'
import { MobileNav } from './mobile-nav'
import { AgentChat } from '@/components/ai-agent/agent-chat'
import { PomodoroButton } from '@/components/pomodoro/pomodoro-button'
import { PomodoroScreen } from '@/components/pomodoro/pomodoro-screen'
import type { UserRole } from '@/lib/mock-data'
import { cn } from '@/lib/utils'

interface AppContextType {
  currentRole: UserRole
  setCurrentRole: (role: UserRole) => void
  sidebarCollapsed: boolean
  setSidebarCollapsed: (collapsed: boolean) => void
}

const AppContext = createContext<AppContextType>({
  currentRole: 'Admin',
  setCurrentRole: () => {},
  sidebarCollapsed: false,
  setSidebarCollapsed: () => {},
})

export function useAppContext() {
  return useContext(AppContext)
}

interface AppShellProps {
  children: React.ReactNode
}

export function AppShell({ children }: AppShellProps) {
  const [currentRole, setCurrentRole] = useState<UserRole>('Admin')
  const [agentOpen, setAgentOpen] = useState(false)
  const [pomodoroOpen, setPomodoroOpen] = useState(false)
  const openPomodoro = () => setPomodoroOpen(true)
  const closePomodoro = useCallback(() => setPomodoroOpen(false), [])
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)

  return (
    <AppContext.Provider value={{ currentRole, setCurrentRole, sidebarCollapsed, setSidebarCollapsed }}>
      <div className="min-h-screen bg-background">
        <Sidebar 
          collapsed={sidebarCollapsed}
          setCollapsed={setSidebarCollapsed}
        />
        <div className={cn(
          "transition-all duration-300",
          sidebarCollapsed ? "lg:pl-16" : "lg:pl-64"
        )}>
          <Topbar
            currentRole={currentRole}
            onRoleChange={setCurrentRole}
            onAgentClick={() => setAgentOpen((v) => !v)}
            onPomodoroClick={openPomodoro}
          />
          <main className="p-3 pb-[calc(var(--bottom-nav)+1rem)] sm:p-4 sm:pb-[calc(var(--bottom-nav)+1.5rem)] md:p-6 md:pb-[calc(var(--bottom-nav)+1.5rem)]">
            <NotificationBanner />
            {children}
          </main>
        </div>
        <MobileNav />
        <PomodoroButton placement="floating" onOpen={openPomodoro} />
        <AgentChat isOpen={agentOpen} setIsOpen={setAgentOpen} />
        <PomodoroScreen open={pomodoroOpen} onClose={closePomodoro} />
      </div>
    </AppContext.Provider>
  )
}
