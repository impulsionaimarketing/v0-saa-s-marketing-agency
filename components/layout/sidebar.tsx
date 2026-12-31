'use client'

import Image from 'next/image'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { ChevronLeft, ChevronRight, Lock } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useModuleAccess } from '@/lib/hooks/use-module-access'
import { NAV_GROUPS, isActivePath } from './nav-items'

interface SidebarProps {
  collapsed: boolean
  setCollapsed: (collapsed: boolean) => void
}

function BlockedIcon({ moduleName }: { moduleName: string }) {
  const { canView, isBlocked, isLoading } = useModuleAccess(moduleName)
  return !isLoading && (isBlocked || !canView) ? <Lock className="h-4 w-4 text-destructive" /> : null
}

// Menu lateral do computador. No celular a navegação fica em mobile-nav.tsx
export function Sidebar({ collapsed, setCollapsed }: SidebarProps) {
  const pathname = usePathname()

  return (
    <aside
      className={cn(
        'fixed left-0 top-0 z-40 hidden h-screen flex-col border-r border-sidebar-border bg-sidebar transition-all duration-300 lg:flex print:hidden',
        collapsed ? 'w-16' : 'w-64',
      )}
    >
      <Link
        href="/"
        className={cn(
          'flex h-16 shrink-0 items-center gap-2.5 border-b border-sidebar-border',
          collapsed ? 'justify-center px-2' : 'px-5',
        )}
      >
        <Image src="/brand/foguete-vermelho.svg" alt={collapsed ? 'Impulsionaí' : ''} width={32} height={32} priority className="h-8 w-8" />
        {!collapsed && <span className="font-display text-xl font-bold tracking-tight">Impulsionaí</span>}
      </Link>

      <nav aria-label="Navegação principal" className="flex-1 overflow-y-auto px-3 py-3">
        {NAV_GROUPS.map((group, index) => (
          <div key={group.title} className={cn(index > 0 && (collapsed ? 'mt-2 border-t border-sidebar-border pt-2' : 'mt-4'))}>
            {!collapsed && <p className="px-3 pb-1 text-xs font-medium text-muted-foreground">{group.title}</p>}
            {group.items.map((item) => {
              const isActive = isActivePath(pathname, item.href)
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={item.onOpen}
                  aria-current={isActive ? 'page' : undefined}
                  title={collapsed ? item.name : undefined}
                  className={cn(
                    'flex items-center gap-3 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors',
                    isActive
                      ? 'bg-sidebar-accent text-sidebar-foreground'
                      : 'text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-foreground',
                    collapsed && 'justify-center px-2',
                  )}
                >
                  <item.icon className={cn('h-5 w-5 shrink-0', isActive && 'text-brand')} />
                  {!collapsed && (
                    <>
                      <span className="flex-1">{item.name}</span>
                      {item.moduleName && <BlockedIcon moduleName={item.moduleName} />}
                    </>
                  )}
                </Link>
              )
            })}
          </div>
        ))}
      </nav>

      <div className="border-t border-sidebar-border p-3">
        <button
          type="button"
          onClick={() => setCollapsed(!collapsed)}
          aria-label={collapsed ? 'Expandir menu' : undefined}
          className="flex w-full items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm text-sidebar-foreground/70 transition-colors hover:bg-sidebar-accent hover:text-sidebar-foreground"
        >
          {collapsed ? (
            <ChevronRight className="h-4 w-4" />
          ) : (
            <>
              <ChevronLeft className="h-4 w-4" />
              <span>Recolher</span>
            </>
          )}
        </button>
      </div>
    </aside>
  )
}
