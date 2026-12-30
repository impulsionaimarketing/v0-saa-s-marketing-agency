import type { PublicationFormat, PublicationStatus } from '@/lib/data/publications'

export const FORMATS: Record<PublicationFormat, string> = {
  reels: 'Reels',
  imagem: 'Imagem',
  carrossel: 'Carrossel',
  story: 'Story',
}

export const STATUS_LABEL: Record<PublicationStatus, string> = {
  rascunho: 'Rascunho',
  pronta: 'Pronta',
  agendada: 'Agendada',
  publicando: 'Publicando',
  publicada: 'Publicada',
  falhou: 'Falhou',
}

export const STATUS_COLOR: Record<PublicationStatus, string> = {
  rascunho: '#94A3B8',
  pronta: '#3B82F6',
  agendada: '#EAB308',
  publicando: '#8B5CF6',
  publicada: '#22C55E',
  falhou: '#EF4444',
}

export const STATUS_TONE: Record<PublicationStatus, 'danger' | 'warning' | 'success' | 'neutral'> = {
  rascunho: 'neutral',
  pronta: 'neutral',
  agendada: 'warning',
  publicando: 'warning',
  publicada: 'success',
  falhou: 'danger',
}

export const CAPTION_LIMIT = 2200
