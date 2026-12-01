// Seguidores do Instagram no relatório. Os números chegam do n8n (que consulta a API do Instagram
// na hora de gerar o relatório): seguidores atuais e quanto entrou/saiu na semana.

export interface FollowersSummary {
  username: string
  followers: number            // seguidores no fechamento da semana
  previous: number | null      // seguidores no início da semana (followers - ganho da semana)
  previous_date: string | null // dia anterior ao início do período
}

// Formato recebido do n8n em POST /api/reports/weekly
export interface InstagramInput {
  client_id: string
  username: string
  followers: number
  gained: number               // saldo da semana: novos seguidores - quem deixou de seguir
}
