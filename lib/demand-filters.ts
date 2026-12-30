export const DEMAND_FILTERS_KEY = 'demands-filters'

export const DEMAND_FILTER_DEFAULTS = {
  searchQuery: '',
  clientFilter: 'all',
  areaFilter: [] as string[],
  responsibleFilter: 'all',
  dateFrom: '',
  dateTo: '',
  statusFilter: 'all' as 'all' | 'a-fazer' | 'fazendo' | 'feito' | 'atrasado',
  sortOption: 'none' as 'none' | 'deadline-asc' | 'deadline-desc',
  groupBy: 'status' as 'status' | 'cliente' | 'agenda',
}

/** Deixa os filtros prontos para a próxima vez que a aba Demandas abrir */
export function presetDemandFilters(filters: Partial<typeof DEMAND_FILTER_DEFAULTS>) {
  localStorage.setItem(DEMAND_FILTERS_KEY, JSON.stringify({ ...DEMAND_FILTER_DEFAULTS, ...filters }))
}
