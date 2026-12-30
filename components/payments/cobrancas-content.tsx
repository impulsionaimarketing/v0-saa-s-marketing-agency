'use client'

import { useState, useEffect, useTransition } from 'react'
import { Button } from '@/components/ui/button'
import { Plus, Calendar } from 'lucide-react'
import { Segmented, SummaryStrip } from '@/components/shared/screen-kit'
import { isPastDay } from '@/lib/day'
import { PaymentsTable } from '@/components/payments/payments-table'
import { PaymentsGrid } from '@/components/payments/payments-grid'
import { PaymentFormDialog } from '@/components/payments/payment-form-dialog'
import { GeneratePaymentsDialog } from '@/components/payments/generate-payments-dialog'
import { PaymentFilters } from '@/components/payments/payment-filters'
import { type Payment } from '@/lib/data/payments'
import { getPaymentsAction } from '@/app/cobrancas/actions'

export function CobrancasContent() {
  const [payments, setPayments] = useState<Payment[]>([])
  const [filteredPayments, setFilteredPayments] = useState<Payment[]>([])
  const [isPending, startTransition] = useTransition()
  const [isDialogOpen, setIsDialogOpen] = useState(false)
  const [isGenerateDialogOpen, setIsGenerateDialogOpen] = useState(false)
  const [selectedPayment, setSelectedPayment] = useState<Payment | null>(null)
  const [activeView, setActiveView] = useState<'table' | 'grid'>('table')

  useEffect(() => {
    loadPayments()
  }, [])

  const loadPayments = () => {
    startTransition(async () => {
      const data = await getPaymentsAction()
      setPayments(data)
      setFilteredPayments(data)
    })
  }

  const handleEdit = (payment: Payment) => {
    setSelectedPayment(payment)
    setIsDialogOpen(true)
  }

  const handleCloseDialog = () => {
    setIsDialogOpen(false)
    setSelectedPayment(null)
  }

  const calculateStats = (data: Payment[] = payments) => {
    const total = data.reduce((sum, p) => sum + p.amount, 0)
    const paid = data.filter((p) => p.is_paid).reduce((sum, p) => sum + p.amount, 0)
    const pending = data
      .filter((p) => !p.is_paid && !isPastDay(p.due_date))
      .reduce((sum, p) => sum + p.amount, 0)
    const overdue = data
      .filter((p) => !p.is_paid && isPastDay(p.due_date))
      .reduce((sum, p) => sum + p.amount, 0)

    return { total, paid, pending, overdue }
  }

  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat('pt-BR', {
      style: 'currency',
      currency: 'BRL',
    }).format(value)
  }

  const stats = calculateStats(filteredPayments)
  const countWhere = (test: (p: Payment) => boolean) => filteredPayments.filter(test).length
  const paidCount = countWhere((p) => p.is_paid)
  const overdueCount = countWhere((p) => !p.is_paid && isPastDay(p.due_date))

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold">Cobranças</h1>
          <p className="hidden text-muted-foreground sm:block">Gerencie os pagamentos dos seus clientes</p>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:flex">
          <Button variant="outline" onClick={() => setIsGenerateDialogOpen(true)}>
            <Calendar className="h-4 w-4" />
            <span className="sm:hidden">Gerar do mês</span>
            <span className="hidden sm:inline">Gerar Pagamentos do Mês</span>
          </Button>
          <Button
            onClick={() => {
              setSelectedPayment(null)
              setIsDialogOpen(true)
            }}
          >
            <Plus className="h-4 w-4" />
            Novo Pagamento
          </Button>
        </div>
      </div>

      <SummaryStrip
        columns={4}
        items={[
          { label: 'Total', value: formatCurrency(stats.total), hint: `${filteredPayments.length} pagamentos` },
          { label: 'Recebido', value: formatCurrency(stats.paid), hint: `${paidCount} pagos`, tone: 'success' },
          { label: 'Pendente', value: formatCurrency(stats.pending), hint: `${filteredPayments.length - paidCount - overdueCount} a receber` },
          { label: 'Atrasado', value: formatCurrency(stats.overdue), hint: `${overdueCount} atrasados`, tone: stats.overdue > 0 ? 'danger' : 'neutral' },
        ]}
      />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <PaymentFilters payments={payments} onFiltersChange={setFilteredPayments} />
        <Segmented
          label="Visão"
          value={activeView}
          onChange={setActiveView}
          options={[
            { value: 'table', label: 'Tabela' },
            { value: 'grid', label: 'Quadrados' },
          ]}
        />
      </div>

      {isPending && payments.length === 0 ? (
        <p className="py-12 text-center text-muted-foreground">Carregando pagamentos...</p>
      ) : filteredPayments.length === 0 ? (
        <p className="py-12 text-center text-muted-foreground">Nenhum pagamento encontrado com os filtros selecionados</p>
      ) : activeView === 'table' ? (
        <PaymentsTable payments={filteredPayments} onUpdate={loadPayments} onEdit={handleEdit} />
      ) : (
        <PaymentsGrid payments={filteredPayments} onUpdate={loadPayments} onEdit={handleEdit} />
      )}

      <PaymentFormDialog
        open={isDialogOpen}
        onOpenChange={handleCloseDialog}
        payment={selectedPayment}
        onSuccess={loadPayments}
      />

      <GeneratePaymentsDialog
        open={isGenerateDialogOpen}
        onOpenChange={setIsGenerateDialogOpen}
        onSuccess={loadPayments}
      />
    </div>
  )
}
