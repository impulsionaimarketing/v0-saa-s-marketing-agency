'use client'

import { useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Check, LayoutGrid, Lock, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent } from '@/components/ui/sheet'
import { useModuleAccess } from '@/lib/hooks/use-module-access'
import { MAX_SHORTCUTS, useNavShortcuts } from '@/lib/hooks/use-nav-shortcuts'
import { cn } from '@/lib/utils'
import { CreateSheet } from './create-sheet'
import { NAV_GROUPS, NAV_ITEMS, isActivePath, type NavItem } from './nav-items'

const tabClass =
  'flex h-full min-w-0 flex-1 flex-col items-center justify-center gap-1 px-0.5 text-[11px] font-medium leading-none text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring'

const tileClass =
  'relative flex min-h-20 flex-col items-center justify-center gap-2 rounded-xl bg-secondary px-1 py-3 text-center text-xs font-medium leading-tight outline-none transition-colors active:bg-accent focus-visible:ring-2 focus-visible:ring-ring'

function BlockedIcon({ moduleName }: { moduleName: string }) {
  const { canView, isBlocked, isLoading } = useModuleAccess(moduleName)
  return !isLoading && (isBlocked || !canView) ? <Lock className="absolute right-2 top-2 h-3.5 w-3.5 text-destructive" aria-label="Sem acesso" /> : null
}

function Tab({ item, active }: { item: NavItem; active: boolean }) {
  return (
    <Link href={item.href} onClick={item.onOpen} aria-current={active ? 'page' : undefined} className={cn(tabClass, active && 'font-semibold text-foreground')}>
      <item.icon className={cn('h-5.5 w-5.5', active && 'text-brand')} />
      <span className="max-w-full truncate">{item.short || item.name}</span>
    </Link>
  )
}

export function MobileNav() {
  const pathname = usePathname()
  const { shortcuts, toggle } = useNavShortcuts()
  const [menuOpen, setMenuOpen] = useState(false)
  const [createOpen, setCreateOpen] = useState(false)
  const [editing, setEditing] = useState(false)

  const tabs = NAV_ITEMS.filter((item) => shortcuts.includes(item.href))
  const onShortcut = tabs.some((item) => isActivePath(pathname, item.href))
  const full = shortcuts.length >= MAX_SHORTCUTS

  const openMenu = () => {
    setEditing(false)
    setMenuOpen(true)
  }

  return (
    <>
      <nav
        aria-label="Navegação principal"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-card pb-[env(safe-area-inset-bottom)] lg:hidden print:hidden"
      >
        <div className="mx-auto flex h-16 max-w-lg items-stretch px-1">
          {tabs.slice(0, 2).map((item) => (
            <Tab key={item.href} item={item} active={isActivePath(pathname, item.href)} />
          ))}
          <div className="flex min-w-0 flex-1 items-center justify-center">
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              aria-label="Criar"
              className="flex h-12 w-12 items-center justify-center rounded-2xl bg-brand text-white outline-none active:opacity-80 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card"
            >
              <Plus className="h-6 w-6" />
            </button>
          </div>
          {tabs.slice(2).map((item) => (
            <Tab key={item.href} item={item} active={isActivePath(pathname, item.href)} />
          ))}
          <button
            type="button"
            onClick={openMenu}
            aria-haspopup="dialog"
            className={cn(tabClass, !onShortcut && 'font-semibold text-foreground')}
          >
            <LayoutGrid className={cn('h-5.5 w-5.5', !onShortcut && 'text-brand')} />
            Menu
          </button>
        </div>
      </nav>

      <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
        <SheetContent
          side="bottom"
          aria-describedby={undefined}
          className="max-h-[90dvh] gap-0 overflow-y-auto rounded-t-2xl px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-5"
        >
          <h2 className="text-lg font-bold">{editing ? 'Escolher atalhos' : 'Menu'}</h2>
          {editing && (
            <p className="mt-1 text-sm text-muted-foreground" role="status">
              {full
                ? `Você já escolheu ${MAX_SHORTCUTS}. Desmarque um para trocar.`
                : `Escolha até ${MAX_SHORTCUTS} abas para a barra de baixo.`}
            </p>
          )}

          <div className="mt-4 space-y-5">
            {NAV_GROUPS.map((group) => (
              <section key={group.title}>
                <h3 className="mb-2 text-sm font-semibold">{group.title}</h3>
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                  {group.items.map((item) => {
                    const picked = shortcuts.includes(item.href)
                    const active = isActivePath(pathname, item.href)
                    if (editing) {
                      return (
                        <button
                          key={item.href}
                          type="button"
                          aria-pressed={picked}
                          disabled={picked ? shortcuts.length === 1 : full}
                          onClick={() => toggle(item.href)}
                          className={cn(tileClass, picked ? 'ring-2 ring-brand' : 'disabled:opacity-45')}
                        >
                          <item.icon className="h-5 w-5" />
                          {item.name}
                          {picked && <Check className="absolute right-2 top-2 h-4 w-4 text-brand" />}
                        </button>
                      )
                    }
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        aria-current={active ? 'page' : undefined}
                        onClick={() => {
                          item.onOpen?.()
                          setMenuOpen(false)
                        }}
                        className={cn(tileClass, active && 'ring-2 ring-brand')}
                      >
                        <item.icon className={cn('h-5 w-5', active && 'text-brand')} />
                        {item.name}
                        {item.moduleName && <BlockedIcon moduleName={item.moduleName} />}
                      </Link>
                    )
                  })}
                </div>
              </section>
            ))}
          </div>

          <Button
            variant={editing ? 'default' : 'outline'}
            className="mt-5 h-12 w-full rounded-xl"
            onClick={() => setEditing((v) => !v)}
          >
            {editing ? 'Pronto' : 'Escolher atalhos da barra'}
          </Button>
        </SheetContent>
      </Sheet>

      <CreateSheet open={createOpen} onOpenChange={setCreateOpen} />
    </>
  )
}
