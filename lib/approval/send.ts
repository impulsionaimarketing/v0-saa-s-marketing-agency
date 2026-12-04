import type { createClient } from '@/lib/supabase/server'

// Gerar o link é enviar para o cliente: o conteúdo passa a aguardar aprovação.
// Ideias continuam em "Aprovação da Ideia"; aprovados e publicados não voltam.
export async function markSentToClient(
  supabase: Awaited<ReturnType<typeof createClient>>,
  productionIds: string[],
  from: string[],
): Promise<void> {
  const { error } = await supabase
    .from('productions')
    .update({ status: 'Aprovação do Cliente', updated_at: new Date().toISOString() })
    .in('id', productionIds)
    .in('status', from)
  if (error) console.error('[approval] erro ao marcar como enviado:', error)
}
