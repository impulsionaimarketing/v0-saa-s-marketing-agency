'use client'

import { useState, useTransition } from 'react'
import { format } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Checkbox } from '@/components/ui/checkbox'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Check, MoreHorizontal, Pencil, Trash2 } from 'lucide-react'
import { type Payment } from '@/lib/data/payments'
import { markPaymentAsPaidAction, markPaymentAsUnpaidAction, deletePaymentAction } from '@/app/cobrancas/actions'
import { cn } from '@/lib/utils'
import { StatusTag } from '@/components/shared/screen-kit'
import { isPastDay, parseDay, startOfToday } from '@/lib/day'
import { toast } from 'sonner'

interface PaymentsTableProps {
  payments: Payment[]
  onUpdate: () => void
  onEdit: (payment: Payment) => void
}

export function PaymentTag({ payment }: { payment: Payment }) {
  if (payment.is_paid) return <StatusTag tone="success">Pago</StatusTag>
  return isPastDay(payment.due_date) ? <StatusTag tone="danger">Atrasado</StatusTag> : <StatusTag tone="warning">Pendente</StatusTag>
}

function PaymentMenu({ payment, onEdit, onDelete }: { payment: Payment; onEdit: (payment: Payment) => void; onDelete: (id: string) => void }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="-mr-2 shrink-0" aria-label={`Opções do pagamento de ${payment.client_name}`}>
          <MoreHorizontal className="h-4 w-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onClick={() => onEdit(payment)}>
          <Pencil className="mr-2 h-4 w-4" />
          Editar
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => onDelete(payment.id)} className="text-destructive">
          <Trash2 className="mr-2 h-4 w-4" />
          Excluir
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

export function PaymentsTable({ payments, onUpdate, onEdit }: PaymentsTableProps) {
  const [isPending, startTransition] = useTransition()
  const [processingId, setProcessingId] = useState<string | null>(null)

  const handleCheckboxChange = async (payment: Payment) => {
    setProcessingId(payment.id)
    startTransition(async () => {
      try {
        if (payment.is_paid) {
          await markPaymentAsUnpaidAction(payment.id)
        } else {
          await markPaymentAsPaidAction(payment.id, format(startOfToday(), 'yyyy-MM-dd'))
        }
        toast.success(payment.is_paid ? 'Voltou para não pago' : 'Marcado como recebido')
        onUpdate()
      } catch (error) {
        console.error('[v0] Error updating payment status:', error)
        toast.error('Erro ao atualizar status do pagamento')
      } finally {
        setProcessingId(null)
      }
    })
  }

  const handleDelete = async (id: string) => {
    if (!confirm('Tem certeza que deseja excluir este pagamento?')) return
    
    startTransition(async () => {
      try {
        await deletePaymentAction(id)
        onUpdate()
      } catch (error) {
        console.error('[v0] Error deleting payment:', error)
        toast.error('Erro ao excluir pagamento')
      }
    })
  }

  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat('pt-BR', {
      style: 'currency',
      currency: 'BRL',
    }).format(value)
  }

  const isOverdue = (dueDate: string, isPaid: boolean) => {
    if (isPaid) return false
    return isPastDay(dueDate)
  }

  return (
    <>
    {/* Celular: uma linha por pagamento */}
    <ul className="divide-y divide-border sm:hidden">
      {payments.map((payment) => (
        <li key={payment.id} className="flex min-h-16 items-center gap-1 py-2">
          <button
            type="button"
            role="checkbox"
            aria-checked={payment.is_paid}
            aria-label={`Pagamento de ${payment.client_name} recebido`}
            disabled={isPending && processingId === payment.id}
            onClick={() => handleCheckboxChange(payment)}
            className="-ml-2.5 flex h-11 w-11 shrink-0 items-center justify-center disabled:opacity-50"
          >
            <span
              className={cn(
                'flex h-6 w-6 items-center justify-center rounded-full border-2',
                payment.is_paid ? 'border-success bg-success text-success-foreground' : 'border-muted-foreground text-transparent',
              )}
            >
              <Check className="h-3.5 w-3.5" />
            </span>
          </button>
          <button type="button" onClick={() => onEdit(payment)} className="min-w-0 flex-1 text-left">
            <span className="block truncate font-semibold">{payment.client_name}</span>
            <span className="block text-sm text-muted-foreground">
              <span className="font-semibold text-foreground">{formatCurrency(payment.amount)}</span>
              {payment.is_paid && payment.paid_date
                ? `, pago em ${format(parseDay(payment.paid_date), 'dd/MM/yy')}`
                : `, vence ${format(parseDay(payment.due_date), 'dd/MM/yy')}`}
              {payment.payment_method ? `, ${payment.payment_method}` : ''}
            </span>
          </button>
          <PaymentTag payment={payment} />
          <PaymentMenu payment={payment} onEdit={onEdit} onDelete={handleDelete} />
        </li>
      ))}
    </ul>

    <div className="hidden overflow-x-auto rounded-2xl border bg-card sm:block">
      <Table className="min-w-[700px]">
        <TableHeader>
          <TableRow>
            <TableHead className="w-12">Pago</TableHead>
            <TableHead>Cliente</TableHead>
            <TableHead>Vencimento</TableHead>
            <TableHead>Valor</TableHead>
            <TableHead>Data Pagamento</TableHead>
            <TableHead>Método</TableHead>
            <TableHead>Status</TableHead>
            <TableHead className="w-12"></TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {payments.length === 0 ? (
            <TableRow>
              <TableCell colSpan={8} className="text-center text-muted-foreground h-24">
                Nenhum pagamento cadastrado
              </TableCell>
            </TableRow>
          ) : (
            payments.map((payment) => (
              <TableRow
                key={payment.id}
                className={cn(
                  'transition-colors',
                  payment.is_paid && 'bg-success/5',
                  isOverdue(payment.due_date, payment.is_paid) && 'bg-destructive/5'
                )}
              >
                <TableCell>
                  <Checkbox
                    checked={payment.is_paid}
                    disabled={isPending && processingId === payment.id}
                    onCheckedChange={() => handleCheckboxChange(payment)}
                  />
                </TableCell>
                <TableCell className="font-medium">{payment.client_name}</TableCell>
                <TableCell>
                  {format(parseDay(payment.due_date), 'dd/MM/yyyy', { locale: ptBR })}
                </TableCell>
                <TableCell className="font-semibold">{formatCurrency(payment.amount)}</TableCell>
                <TableCell>
                  {payment.paid_date
                    ? format(parseDay(payment.paid_date), 'dd/MM/yyyy', { locale: ptBR })
                    : '-'}
                </TableCell>
                <TableCell>{payment.payment_method || '-'}</TableCell>
                <TableCell>
                  <PaymentTag payment={payment} />
                </TableCell>
                <TableCell>
                  <PaymentMenu payment={payment} onEdit={onEdit} onDelete={handleDelete} />
                </TableCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
    </div>
    </>
  )
}
