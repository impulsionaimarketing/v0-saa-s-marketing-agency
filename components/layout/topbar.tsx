'use client'

import Image from 'next/image'
import Link from 'next/link'
import { Search, LogOut, Sparkles, Sun, Moon } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { NotificationBell } from '@/components/notifications/notification-bell'
import { PomodoroButton } from '@/components/pomodoro/pomodoro-button'
import { useAuth } from '@/lib/hooks/use-auth'
import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { clearAuthCookie } from '@/lib/auth/cookies'

interface TopbarProps {
  onRoleChange?: (role: string) => void
  currentRole?: string
  onAgentClick?: () => void
  onPomodoroClick?: () => void
}

export function Topbar({ onRoleChange, currentRole, onAgentClick, onPomodoroClick }: TopbarProps) {
  const [searchQuery, setSearchQuery] = useState('')
  const [isLight, setIsLight] = useState(false)
  const { user, logout } = useAuth()
  const router = useRouter()

  useEffect(() => {
    const saved = localStorage.getItem('theme')
    if (saved === 'light') {
      document.documentElement.classList.add('light')
      setIsLight(true)
    }
  }, [])

  const toggleTheme = () => {
    const next = !isLight
    setIsLight(next)
    if (next) {
      document.documentElement.classList.add('light')
      localStorage.setItem('theme', 'light')
    } else {
      document.documentElement.classList.remove('light')
      localStorage.setItem('theme', 'dark')
    }
  }

  const handleLogout = async () => {
    localStorage.removeItem('user')
    await clearAuthCookie()
    router.push('/auth/login')
  }

  const userInitial = user?.name?.charAt(0).toUpperCase() || 'U'

  return (
    <header className="group sticky top-0 z-30 flex h-14 sm:h-16 items-center justify-between border-b border-border bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60 px-3 sm:px-6 gap-2 sm:gap-4">
      {/* Marca: no celular fica no topo, porque o menu lateral só existe no computador */}
      <Link href="/" className="flex shrink-0 items-center gap-2 lg:hidden">
        <Image src="/brand/foguete-vermelho.svg" alt="" width={28} height={28} priority className="h-7 w-7" />
        <span className="font-display text-lg font-bold tracking-tight max-sm:group-has-data-pomodoro:hidden">Impulsionaí</span>
      </Link>

      {/* Search */}
      <div className="hidden sm:flex items-center gap-4 flex-1 max-w-md">
        <div className="relative w-full">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            placeholder="Buscar..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 bg-secondary border-border text-sm"
          />
        </div>
      </div>

      {/* Right side */}
      <div className="flex items-center gap-0.5 sm:gap-2 ml-auto">
        {onPomodoroClick && <PomodoroButton placement="topbar" onOpen={onPomodoroClick} />}
        {onAgentClick && (
          <Button variant="ghost" size="icon" className="h-10 w-10 lg:hidden" onClick={onAgentClick} aria-label="Assistente IA">
            <Sparkles className="h-5 w-5" />
          </Button>
        )}
        {/* Theme toggle */}
        <Button
          variant="ghost"
          size="sm"
          onClick={toggleTheme}
          className="h-10 w-10"
          title={isLight ? 'Mudar para tema escuro' : 'Mudar para tema claro'}
        >
          {isLight ? <Moon className="h-4 w-4 sm:h-5 sm:w-5" /> : <Sun className="h-4 w-4 sm:h-5 sm:w-5" />}
        </Button>
        {/* Notifications */}
        <NotificationBell />

        {/* User menu with logout */}
        {user ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="sm" className="gap-1 sm:gap-2 h-10 px-1.5 sm:px-3">
                <div className="flex h-7 w-7 sm:h-8 sm:w-8 items-center justify-center rounded-full bg-primary text-primary-foreground text-xs font-bold">
                  {userInitial}
                </div>
                <div className="hidden md:flex flex-col items-start">
                  <span className="text-xs font-medium leading-tight">{user.name}</span>
                  <span className="text-xs text-muted-foreground leading-tight">{user.email}</span>
                </div>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuLabel>Minha Conta</DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem disabled className="flex flex-col gap-2">
                <span className="font-medium text-sm">{user.name}</span>
                <span className="text-xs text-muted-foreground">{user.email}</span>
                <span className="text-xs text-muted-foreground">Função: {user.role}</span>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={handleLogout} className="text-destructive cursor-pointer">
                <LogOut className="h-4 w-4 mr-2" />
                Sair
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        ) : null}
      </div>
    </header>
  )
}
