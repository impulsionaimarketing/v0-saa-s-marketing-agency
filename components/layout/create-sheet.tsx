'use client'

import { useState } from 'react'
import { CalendarDays, ClipboardList, CreditCard, Film, Kanban, Lock, Send, Users, type LucideIcon } from 'lucide-react'
import { ClientFormDialog } from '@/components/clients/client-form-dialog'
import { CRMLeadFormDialogControlled } from '@/components/crm/crm-lead-form-dialog'
import { DemandFormDialog } from '@/components/demands/demand-form-dialog'
import { PaymentFormDialog } from '@/components/payments/payment-form-dialog'
import { ProductionFormDialog } from '@/components/productions/production-form-dialog'
import { Sheet, SheetContent } from '@/components/ui/sheet'
import { useModuleAccess } from '@/lib/hooks/use-module-access'

type FormKey = 'demanda' | 'producao' | 'lead' | 'cliente' | 'pagamento'

interface CreateOption {
  label: string
  icon: LucideIcon
  moduleName?: string
  form?: FormKey
  /** Formulários que dependem da própria página abrem por ela */
  href?: string
}

const OPTIONS: CreateOption[] = [
  { label: 'Demanda', icon: ClipboardList, moduleName: 'demandas', form: 'demanda' },
  { label: 'Produção', icon: Film, moduleName: 'producoes', form: 'producao' },
  { label: 'Publicação', icon: Send, moduleName: 'producoes', href: '/publicacoes?novo=1' },
  { label: 'Item no calendário', icon: CalendarDays, moduleName: 'demandas', href: '/calendario?novo=1' },
  { label: 'Lead', icon: Kanban, moduleName: 'crm', form: 'lead' },
  { label: 'Cliente', icon: Users, moduleName: 'clientes', form: 'cliente' },
  { label: 'Pagamento', icon: CreditCard, moduleName: 'cobrancas', form: 'pagamento' },
]

const TARGET: Record<FormKey, string> = {
  demanda: '/demandas',
  producao: '/producao',
  lead: '/crm',
  cliente: '/clientes',
  pagamento: '/cobrancas',
}

const optionClass =
  'flex min-h-14 w-full items-center gap-3 rounded-xl bg-secondary px-4 text-left text-sm font-medium outline-none transition-colors active:bg-accent focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50'

function OptionButton({ option, disabled, onPick }: { option: CreateOption; disabled?: boolean; onPick: (form: FormKey) => void }) {
  const content = (
    <>
      <option.icon className="h-5 w-5 shrink-0" />
      <span className="flex-1">{option.label}</span>
      {disabled && <Lock className="h-4 w-4 text-destructive" aria-label="Sem acesso" />}
    </>
  )
  if (option.href && !disabled) return <a href={option.href} className={optionClass}>{content}</a>
  return (
    <button type="button" disabled={disabled} onClick={() => option.form && onPick(option.form)} className={optionClass}>
      {content}
    </button>
  )
}

function GuardedOption({ option, moduleName, onPick }: { option: CreateOption; moduleName: string; onPick: (form: FormKey) => void }) {
  const { canView, isLoading } = useModuleAccess(moduleName)
  return <OptionButton option={option} disabled={!isLoading && !canView} onPick={onPick} />
}

export function CreateSheet({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const [form, setForm] = useState<FormKey | null>(null)

  const pick = (next: FormKey) => {
    onOpenChange(false)
    setForm(next)
  }

  const control = (key: FormKey) => ({
    open: form === key,
    onOpenChange: (value: boolean) => setForm(value ? key : null),
    // Cada página carrega a própria lista ao abrir, então abrir de novo já mostra o item criado
    onSuccess: () => window.location.assign(TARGET[key]),
  })

  return (
    <>
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent
          side="bottom"
          aria-describedby={undefined}
          className="max-h-[85dvh] gap-0 overflow-y-auto rounded-t-2xl px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-5"
        >
          <h2 className="mb-4 text-lg font-bold">Criar</h2>
          <div className="grid gap-2 sm:grid-cols-2">
            {OPTIONS.map((option) =>
              option.moduleName ? (
                <GuardedOption key={option.label} option={option} moduleName={option.moduleName} onPick={pick} />
              ) : (
                <OptionButton key={option.label} option={option} onPick={pick} />
              ),
            )}
          </div>
        </SheetContent>
      </Sheet>

      {form === 'demanda' && <DemandFormDialog {...control('demanda')} />}
      {form === 'producao' && <ProductionFormDialog {...control('producao')} />}
      {form === 'cliente' && <ClientFormDialog {...control('cliente')} />}
      {form === 'lead' && <CRMLeadFormDialogControlled {...control('lead')} />}
      {form === 'pagamento' && <PaymentFormDialog {...control('pagamento')} />}
    </>
  )
}
