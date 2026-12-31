import {
  AlertTriangle,
  Calendar,
  CalendarDays,
  CheckSquare,
  ClipboardList,
  CreditCard,
  FileText,
  Film,
  Instagram,
  Kanban,
  LayoutDashboard,
  Send,
  Settings,
  Target,
  Timer,
  UserCircle,
  Users,
  type LucideIcon,
} from 'lucide-react'
import { enterFullscreen } from '@/lib/pomodoro'

export interface NavItem {
  name: string
  /** Nome curto para a barra de baixo, quando o completo não cabe */
  short?: string
  href: string
  icon: LucideIcon
  moduleName?: string
  /** Roda no clique, antes de abrir a aba */
  onOpen?: () => void
}

export const NAV_GROUPS: { title: string; items: NavItem[] }[] = [
  {
    title: 'Dia a dia',
    items: [
      { name: 'Dashboard', href: '/', icon: LayoutDashboard, moduleName: 'dashboard' },
      { name: 'Demandas', href: '/demandas', icon: ClipboardList, moduleName: 'demandas' },
      { name: 'Calendário', href: '/calendario', icon: CalendarDays, moduleName: 'demandas' },
      { name: 'Pomodoro', href: '/pomodoro', icon: Timer, onOpen: enterFullscreen },
      { name: 'Alertas', href: '/alertas', icon: AlertTriangle, moduleName: 'alertas' },
    ],
  },
  {
    title: 'Conteúdo',
    items: [
      { name: 'Produção', href: '/producao', icon: Film, moduleName: 'producoes' },
      { name: 'Publicações', href: '/publicacoes', icon: Send, moduleName: 'producoes' },
      { name: 'Stories Automáticos', short: 'Stories', href: '/stories-automaticos', icon: Instagram, moduleName: 'stories_automaticos' },
      { name: 'Cronograma Mensal', short: 'Cronograma', href: '/cronograma', icon: Calendar, moduleName: 'cronograma' },
    ],
  },
  {
    title: 'Clientes e vendas',
    items: [
      { name: 'CRM', href: '/crm', icon: Kanban, moduleName: 'crm' },
      { name: 'Clientes', href: '/clientes', icon: Users, moduleName: 'clientes' },
      { name: 'Onboarding', href: '/onboarding', icon: CheckSquare, moduleName: 'onboarding' },
    ],
  },
  {
    title: 'Gestão',
    items: [
      { name: 'Cobranças', href: '/cobrancas', icon: CreditCard, moduleName: 'cobrancas' },
      { name: 'Tráfego Pago', short: 'Tráfego', href: '/trafego', icon: Target, moduleName: 'campanhas' },
      { name: 'Relatórios', href: '/relatorios', icon: FileText, moduleName: 'relatorios' },
      { name: 'Colaboradores', short: 'Equipe', href: '/colaboradores', icon: UserCircle, moduleName: 'usuarios' },
      { name: 'Configurações', short: 'Ajustes', href: '/configuracoes', icon: Settings, moduleName: 'configuracoes' },
    ],
  },
]

export const NAV_ITEMS = NAV_GROUPS.flatMap((group) => group.items)

export function isActivePath(pathname: string, href: string) {
  return pathname === href || (href !== '/' && pathname.startsWith(`${href}/`))
}
