// Datas sem hora ("2026-12-30") viram meia-noite em Londres quando passam por
// new Date(), o que no Brasil aparece como o dia anterior. Aqui elas ficam no dia certo.

export function parseDay(value: string): Date {
  const day = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  return day ? new Date(Number(day[1]), Number(day[2]) - 1, Number(day[3])) : new Date(value)
}

export function startOfToday(): Date {
  const now = new Date()
  return new Date(now.getFullYear(), now.getMonth(), now.getDate())
}

/** Vence hoje ainda não é atraso: só conta a partir do dia seguinte */
export function isPastDay(value: string): boolean {
  return parseDay(value) < startOfToday()
}

/**
 * Horário do prazo ("15:30"), ou vazio quando a pessoa não definiu hora.
 * 00:00 e 03:00 são o que fica gravado quando só a data foi escolhida
 * (03:00 é a meia-noite do Brasil no horário de Londres).
 */
export function deadlineTime(value: string | null | undefined): string {
  const time = /T(\d{2}:\d{2})/.exec(value || '')?.[1] || ''
  return time === '00:00' || time === '03:00' ? '' : time
}

/** Junta a data (ou "Hoje") com o horário, quando existe */
export function withTime(label: string, value: string | null | undefined): string {
  const time = deadlineTime(value)
  return time ? `${label}, ${time}` : label
}
