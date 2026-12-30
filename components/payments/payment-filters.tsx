'use client'

import { useState, useMemo, useEffect } from 'react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
  DropdownMenuCheckboxItem,
  DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu'
import { FilterPill, PillRow } from '@/components/shared/screen-kit'
import { isPastDay, parseDay } from '@/lib/day'
import { cn } from '@/lib/utils'
import { ChevronDown, X } from 'lucide-react'
import { type Payment } from '@/lib/data/payments'
import { format } from 'date-fns'

interface PaymentFiltersProps {
  payments: Payment[]
  onFiltersChange: (filtered: Payment[]) => void
}

const STATUS = [
  { value: 'pago', label: 'Pago' },
  { value: 'pendente', label: 'Pendente' },
  { value: 'atrasado', label: 'Atrasado' },
]

export function PaymentFilters({ payments, onFiltersChange }: PaymentFiltersProps) {
  const [selectedMonth, setSelectedMonth] = useState<string>('all')
  const [selectedStatus, setSelectedStatus] = useState<Set<string>>(new Set())
  const [selectedClient, setSelectedClient] = useState<string>('all')

  // Get unique months from payments
  const availableMonths = useMemo(() => {
    const months = new Set<string>()
    payments.forEach((payment) => {
      const monthYear = format(parseDay(payment.due_date), 'MM/yyyy')
      months.add(monthYear)
    })
    // Mais recente primeiro, comparando ano antes do mês
    const key = (month: string) => month.slice(3) + month.slice(0, 2)
    return Array.from(months).sort((a, b) => key(b).localeCompare(key(a)))
  }, [payments])

  // Get unique clients
  const uniqueClients = useMemo(() => {
    const clients = new Set<string>()
    payments.forEach((payment) => {
      if (payment.client_name) {
        clients.add(payment.client_name)
      }
    })
    return Array.from(clients).sort()
  }, [payments])

  // Apply filters
  useEffect(() => {
    let filtered = payments

    if (selectedMonth !== 'all') {
      filtered = filtered.filter((payment) => {
        const monthYear = format(parseDay(payment.due_date), 'MM/yyyy')
        return monthYear === selectedMonth
      })
    }

    if (selectedStatus.size > 0) {
      filtered = filtered.filter((payment) => {
        if (selectedStatus.has('pago')) {
          if (payment.is_paid) return true
        }
        if (selectedStatus.has('pendente')) {
          if (!payment.is_paid && !isPastDay(payment.due_date)) return true
        }
        if (selectedStatus.has('atrasado')) {
          if (!payment.is_paid && isPastDay(payment.due_date)) return true
        }
        return false
      })
    }

    if (selectedClient !== 'all') {
      filtered = filtered.filter((payment) => payment.client_name === selectedClient)
    }

    onFiltersChange(filtered)
  }, [selectedMonth, selectedStatus, selectedClient, payments, onFiltersChange])

  const isFiltered = selectedMonth !== 'all' || selectedStatus.size > 0 || selectedClient !== 'all'

  const handleClearFilters = () => {
    setSelectedMonth('all')
    setSelectedStatus(new Set())
    setSelectedClient('all')
  }

  const toggleStatus = (status: string) => {
    const newStatus = new Set(selectedStatus)
    if (newStatus.has(status)) {
      newStatus.delete(status)
    } else {
      newStatus.add(status)
    }
    setSelectedStatus(newStatus)
  }

  return (
    <PillRow>
      <FilterPill
        label="Mês"
        value={selectedMonth}
        onChange={setSelectedMonth}
        options={[{ value: 'all', label: 'Todos os meses' }, ...availableMonths.map((month) => ({ value: month, label: month }))]}
      />

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="secondary"
            className={cn(
              'shrink-0 gap-1.5 rounded-xl px-3',
              selectedStatus.size > 0 && 'bg-foreground text-background hover:bg-foreground/90',
            )}
          >
            {selectedStatus.size === 0
              ? 'Todos os status'
              : STATUS.filter((status) => selectedStatus.has(status.value)).map((status) => status.label).join(', ')}
            <ChevronDown className="h-4 w-4 opacity-60" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-48">
          <DropdownMenuCheckboxItem checked={selectedStatus.size === 0} onCheckedChange={() => setSelectedStatus(new Set())}>
            Todos os status
          </DropdownMenuCheckboxItem>
          <DropdownMenuSeparator />
          {STATUS.map((status) => (
            <DropdownMenuCheckboxItem
              key={status.value}
              checked={selectedStatus.has(status.value)}
              onSelect={(e) => e.preventDefault()}
              onCheckedChange={() => toggleStatus(status.value)}
            >
              {status.label}
            </DropdownMenuCheckboxItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>

      <FilterPill
        label="Cliente"
        value={selectedClient}
        onChange={setSelectedClient}
        options={[{ value: 'all', label: 'Todos os clientes' }, ...uniqueClients.map((client) => ({ value: client, label: client }))]}
      />

      {isFiltered && (
        <Button variant="ghost" onClick={handleClearFilters} className="shrink-0 gap-1 px-2">
          <X className="h-4 w-4" />
          Limpar
        </Button>
      )}
    </PillRow>
  )
}
