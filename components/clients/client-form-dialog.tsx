'use client'

import React from "react"
import { DollarSign } from 'lucide-react'

import { useState, useTransition, useEffect } from 'react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Plus, Loader2, Building2, MessageSquare, TrendingUp, Trash2, Smartphone, Instagram, Search } from 'lucide-react'
import { CRM_SERVICES, type ClientService } from '@/lib/data/crm-config'
import { lookupInstagramId, listConnectedInstagram, type ConnectedInstagram } from '@/lib/data/instagram-lookup'
import { listMetaAdAccounts, type MetaAdAccount } from '@/lib/data/meta-ad-accounts'
import { createClientRecord, updateClient, type Client, type WhatsAppInstance, type InstagramAccount } from '@/lib/data/clients'

interface ClientFormDialogProps {
  client?: Client | null
  onSuccess?: () => void
  trigger?: React.ReactNode
  // Modo controlado (sem botão próprio), usado pelo CRM para editar um cliente
  open?: boolean
  onOpenChange?: (open: boolean) => void
}

export function ClientFormDialog({ client, onSuccess, trigger, open: openProp, onOpenChange }: ClientFormDialogProps) {
  const [openState, setOpenState] = useState(false)
  const controlled = openProp !== undefined
  const open = controlled ? openProp : openState
  const setOpen = (v: boolean) => (controlled ? onOpenChange?.(v) : setOpenState(v))
  const [isPending, startTransition] = useTransition()
  const [instances, setInstances] = useState<WhatsAppInstance[]>(
    client?.whatsapp_instances || []
  )
  const [instagramAccounts, setInstagramAccounts] = useState<InstagramAccount[]>(
    client?.instagram_accounts || []
  )
  const [services, setServices] = useState<ClientService[]>(client?.services ?? [])
  const [newInstagram, setNewInstagram] = useState<InstagramAccount>({
    username: '',
    account_id: '',
  })
  const [igLooking, setIgLooking] = useState(false)
  // Contas de Instagram que o nosso acesso já enxerga: aparecem como sugestão enquanto digita
  const [connected, setConnected] = useState<ConnectedInstagram[]>([])
  const [connectedState, setConnectedState] = useState<'idle' | 'loading' | 'ok' | 'erro'>('idle')
  const [showSuggestions, setShowSuggestions] = useState(false)

  const loadConnected = async () => {
    if (connectedState === 'loading' || connectedState === 'ok') return
    setConnectedState('loading')
    const r = await listConnectedInstagram()
    setConnected(r.accounts)
    setConnectedState(r.ok ? 'ok' : 'erro')
  }

  const suggestionQuery = newInstagram.username.replace(/^@/, '').trim().toLowerCase()
  const suggestions = connected
    .filter((a) => !instagramAccounts.some((x) => x.account_id === a.id))
    .filter((a) =>
      !suggestionQuery ||
      [a.username, a.name, a.page].some((t) => (t || '').toLowerCase().includes(suggestionQuery)),
    )
    .slice(0, 8)

  const pickSuggestion = (a: ConnectedInstagram) => {
    setNewInstagram({ username: a.username || '', account_id: a.id })
    setShowSuggestions(false)
    const seguidores = a.followers != null ? ` · ${new Intl.NumberFormat('pt-BR').format(a.followers)} seguidores` : ''
    setIgMessage({ ok: true, text: `Selecionado: ${a.name || a.username}${seguidores}. Confira se é o perfil certo.` })
  }
  const [igMessage, setIgMessage] = useState<{ ok: boolean; text: string } | null>(null)

  // Busca o ID da conta profissional pelo @ e preenche o campo. Devolve o ID (ou null se não achou).
  const findInstagramId = async (): Promise<string | null> => {
    setIgMessage(null)
    setIgLooking(true)
    try {
      const r = await lookupInstagramId(newInstagram.username)
      if (!r.ok || !r.id) {
        setIgMessage({ ok: false, text: r.error || 'Não encontrei esse perfil.' })
        return null
      }
      setNewInstagram((prev) => ({ ...prev, username: r.username || prev.username, account_id: r.id! }))
      const seguidores = r.followers != null ? ` · ${new Intl.NumberFormat('pt-BR').format(r.followers)} seguidores` : ''
      setIgMessage({ ok: true, text: `Encontrado: ${r.name || r.username}${seguidores}. Confira se é o perfil certo.` })
      return r.id
    } finally {
      setIgLooking(false)
    }
  }

  // Sync form data and instances whenever the dialog opens
  useEffect(() => {
    if (open) {
      setInstances(client?.whatsapp_instances || [])
      setInstagramAccounts(client?.instagram_accounts || [])
      setNewInstagram({ username: '', account_id: '' })
      setServices(client?.services ?? [])
      setFormData({
        name: client?.name || '',
        type: client?.type || 'Serviço',
        campaign_type: client?.campaign_type || 'Mensagem',
        payment_frequency: client?.payment_frequency || 'Mensal',
        plan: client?.plan || '',
        monthly_value: client?.monthly_value?.toString() || '',
        payment_day: client?.payment_day?.toString() || '10',
        contract_status: client?.contract_status || 'Ativo',
        contract_start_date: client?.contract_start_date?.split('T')[0] || '',
        contract_end_date: client?.contract_end_date?.split('T')[0] || '',
        renewal_date: client?.renewal_date?.split('T')[0] || '',
        month_status: client?.month_status || 'green',
        whatsapp_group_name: client?.whatsapp_group_name || '',
        whatsapp_group_id: client?.whatsapp_group_id || '',
        ad_account_name: client?.ad_account_name || '',
        ad_account_id: client?.ad_account_id || '',
        business_manager_id: client?.business_manager_id || '',
        google_ads_id: client?.google_ads_id || '',
      })
    }
  }, [open, client])
  const [newInstance, setNewInstance] = useState<WhatsAppInstance>({
    instance_name: '',
    phone_number: '',
    evolution_instance_id: '',
    pixel_mensagem: '',
    status: 'pending',
    is_primary: false,
  })
  
  const [formData, setFormData] = useState({
    name: client?.name || '',
    type: client?.type || 'Serviço',
    campaign_type: client?.campaign_type || 'Mensagem',
    payment_frequency: client?.payment_frequency || 'Mensal',
    plan: client?.plan || '',
    monthly_value: client?.monthly_value?.toString() || '',
    payment_day: client?.payment_day?.toString() || '10',
    contract_status: client?.contract_status || 'Ativo',
    contract_start_date: client?.contract_start_date?.split('T')[0] || '',
    contract_end_date: client?.contract_end_date?.split('T')[0] || '',
    renewal_date: client?.renewal_date?.split('T')[0] || '',
    month_status: client?.month_status || 'green',
    whatsapp_group_name: client?.whatsapp_group_name || '',
    whatsapp_group_id: client?.whatsapp_group_id || '',
    ad_account_name: client?.ad_account_name || '',
    ad_account_id: client?.ad_account_id || '',
    business_manager_id: client?.business_manager_id || '',
    google_ads_id: client?.google_ads_id || '',
  })

  // Contas de anúncios que o nosso acesso enxerga: sugestão enquanto digita o nome ou o ID
  const [adAccounts, setAdAccounts] = useState<MetaAdAccount[]>([])
  const [adState, setAdState] = useState<'idle' | 'loading' | 'ok' | 'erro'>('idle')
  const [adField, setAdField] = useState<'name' | 'id' | null>(null)

  const loadAdAccounts = async () => {
    if (adState === 'loading' || adState === 'ok') return
    setAdState('loading')
    const r = await listMetaAdAccounts()
    setAdAccounts(r.accounts)
    setAdState(r.ok ? 'ok' : 'erro')
  }

  const adQuery = (adField === 'id' ? formData.ad_account_id : formData.ad_account_name)
    .replace(/^act_/i, '')
    .trim()
    .toLowerCase()
  const adSuggestions = adAccounts
    .filter((a) => !adQuery || [a.name, a.account_id, a.business_name, a.business_id].some((t) => (t || '').toLowerCase().includes(adQuery)))
    .slice(0, 8)

  // Preenche nome, ID da conta e Business de uma vez
  const pickAdAccount = (a: MetaAdAccount) => {
    setFormData((prev) => ({
      ...prev,
      ad_account_name: a.name || prev.ad_account_name,
      ad_account_id: a.account_id,
      business_manager_id: a.business_id || prev.business_manager_id,
    }))
    setAdField(null)
  }

  const renderAdSuggestions = (field: 'name' | 'id') =>
    adField === field && (
      <div className="absolute left-0 right-0 top-full z-50 mt-1 max-h-72 overflow-y-auto rounded-md border border-border bg-popover p-1 shadow-md sm:min-w-[22rem]">
        {adState === 'loading' && (
          <p className="flex items-center gap-2 px-2 py-2 text-xs text-muted-foreground">
            <Loader2 className="h-3 w-3 animate-spin" /> Carregando contas de anúncios...
          </p>
        )}
        {adState === 'erro' && (
          <p className="px-2 py-2 text-xs text-muted-foreground">Não consegui listar as contas. Digite o ID manualmente.</p>
        )}
        {adState === 'ok' && adSuggestions.length === 0 && (
          <p className="px-2 py-2 text-xs text-muted-foreground">Nenhuma conta parecida na lista do seu acesso.</p>
        )}
        {adSuggestions.length > 0 && (
          <p className="px-2 pb-1 pt-1.5 text-[11px] uppercase tracking-wide text-muted-foreground">Contas de anúncios do seu acesso</p>
        )}
        {adSuggestions.map((a) => (
          <button
            key={a.account_id}
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => pickAdAccount(a)}
            className="flex w-full flex-col rounded-sm px-2 py-1.5 text-left hover:bg-accent"
          >
            <span className="text-sm font-medium">{a.name || a.account_id}</span>
            <span className="text-xs text-muted-foreground">
              {a.account_id}
              {a.business_name && ` · ${a.business_name}`}
              {a.status && !a.active && <span className="text-destructive"> · {a.status}</span>}
            </span>
          </button>
        ))}
      </div>
    )

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    
    startTransition(async () => {
      try {
        const data = {
          name: formData.name,
          type: formData.type as Client['type'],
          campaign_type: formData.campaign_type as Client['campaign_type'],
          payment_frequency: formData.payment_frequency as Client['payment_frequency'],
          plan: formData.plan,
          monthly_value: parseFloat(formData.monthly_value),
          payment_day: formData.payment_day ? parseInt(formData.payment_day) : 10,
          contract_status: formData.contract_status as Client['contract_status'],
          contract_start_date: formData.contract_start_date || null,
          contract_end_date: formData.contract_end_date || null,
          renewal_date: formData.renewal_date || null,
          month_status: formData.month_status as Client['month_status'],
          whatsapp_group_name: formData.whatsapp_group_name || null,
          whatsapp_group_id: formData.whatsapp_group_id || null,
          whatsapp_instances: instances,
          ad_account_name: formData.ad_account_name || null,
          ad_account_id: formData.ad_account_id || null,
          business_manager_id: formData.business_manager_id || null,
          google_ads_id: formData.google_ads_id || null,
          instagram_accounts: instagramAccounts,
          services: services.filter((s) => s.name.trim()),
        }

        if (client) {
          await updateClient(client.id, data)
        } else {
          await createClientRecord(data)
        }

        setOpen(false)
        onSuccess?.()
        
        if (!client) {
          setFormData({
            name: '',
            type: 'Serviço',
            campaign_type: 'Mensagem',
            plan: '',
            monthly_value: '',
            contract_status: 'Ativo',
            renewal_date: '',
            month_status: 'green',
            whatsapp_group_name: '',
            whatsapp_group_id: '',
            ad_account_name: '',
            ad_account_id: '',
            business_manager_id: '',
            google_ads_id: '',
          })
          setInstagramAccounts([])
          setNewInstagram({ username: '', account_id: '' })
        }
      } catch (error) {
        console.error('[v0] Error saving client:', error)
      }
    })
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {!controlled && (
        <DialogTrigger asChild>
          {trigger || (
            <Button className="gap-2">
              <Plus className="h-4 w-4" />
              Novo Cliente
            </Button>
          )}
        </DialogTrigger>
      )}
      <DialogContent className="w-[95vw] sm:max-w-[650px] max-h-[90vh] overflow-y-auto bg-card border-border p-4 sm:p-6">
        <form onSubmit={handleSubmit}>
          <DialogHeader>
            <DialogTitle className="text-lg sm:text-xl">{client ? 'Editar Cliente' : 'Novo Cliente'}</DialogTitle>
            <DialogDescription className="text-xs sm:text-sm">
              {client ? 'Atualize as informações do cliente.' : 'Preencha os dados do novo cliente.'}
            </DialogDescription>
          </DialogHeader>
          
          <Tabs defaultValue="basic" className="mt-4">
            <div className="overflow-x-auto -mx-2 px-2 sm:mx-0 sm:px-0">
              <TabsList className="grid w-max sm:w-full grid-cols-4 min-w-full">
              <TabsTrigger value="basic" className="gap-2">
                <Building2 className="h-4 w-4" />
                Dados Básicos
              </TabsTrigger>
              <TabsTrigger value="financial" className="gap-2">
                <DollarSign className="h-4 w-4" />
                Financeiro
              </TabsTrigger>
              <TabsTrigger value="whatsapp" className="gap-2">
                <MessageSquare className="h-4 w-4" />
                WhatsApp
              </TabsTrigger>
              <TabsTrigger value="ads" className="gap-2 text-xs sm:text-sm">
                <TrendingUp className="h-4 w-4" />
                Anúncios
              </TabsTrigger>
            </TabsList>
            </div>

            <TabsContent value="basic" className="space-y-4 mt-4">
              <div className="grid gap-2">
                <Label htmlFor="name">Nome da Empresa *</Label>
                <Input
                  id="name"
                  value={formData.name}
                  onChange={(e) => setFormData(prev => ({ ...prev, name: e.target.value }))}
                  placeholder="Nome da empresa"
                  className="bg-secondary border-border"
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                <div className="grid gap-2">
                  <Label htmlFor="type">Tipo *</Label>
                  <Select
                    value={formData.type}
                    onValueChange={(value) => setFormData(prev => ({ ...prev, type: value }))}
                  >
                    <SelectTrigger className="bg-secondary border-border">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Serviço">Servi��o</SelectItem>
                      <SelectItem value="Infoproduto">Infoproduto</SelectItem>
                      <SelectItem value="Local">Local</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="grid gap-2">
                  <Label htmlFor="campaign_type">Tipo de Campanha *</Label>
                  <Select
                    value={formData.campaign_type}
                    onValueChange={(value) => setFormData(prev => ({ ...prev, campaign_type: value }))}
                  >
                    <SelectTrigger className="bg-secondary border-border">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Mensagem">Mensagem</SelectItem>
                      <SelectItem value="Venda">Venda</SelectItem>
                      <SelectItem value="Lead">Lead</SelectItem>
                      <SelectItem value="Alcance">Alcance</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                <div className="grid gap-2">
                  <Label htmlFor="plan">Plano *</Label>
                  <Input
                    id="plan"
                    value={formData.plan}
                    onChange={(e) => setFormData(prev => ({ ...prev, plan: e.target.value }))}
                    placeholder="Ex: Básico, Premium"
                    className="bg-secondary border-border"
                    required
                  />
                </div>

                <div className="grid gap-2">
                  <Label htmlFor="month_status">Status do Mês</Label>
                  <Select
                    value={formData.month_status}
                    onValueChange={(value) => setFormData(prev => ({ ...prev, month_status: value }))}
                  >
                    <SelectTrigger className="bg-secondary border-border">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="green">Verde (Tudo OK)</SelectItem>
                      <SelectItem value="yellow">Amarelo (Atenção)</SelectItem>
                      <SelectItem value="red">Vermelho (Crítico)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </TabsContent>

            <TabsContent value="financial" className="space-y-4 mt-4">
              <div className="rounded-lg border border-border bg-secondary/30 p-4">
                <h4 className="font-medium mb-3">Informações de Pagamento</h4>
                
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                    <div className="grid gap-2">
                      <Label htmlFor="payment_frequency">Frequência de Pagamento</Label>
                      <Select
                        value={formData.payment_frequency}
                        onValueChange={(value) => setFormData(prev => ({ ...prev, payment_frequency: value }))}
                      >
                        <SelectTrigger className="bg-background border-input">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="Mensal">Mensal</SelectItem>
                          <SelectItem value="Trimestral">Trimestral</SelectItem>
                          <SelectItem value="Semestral">Semestral</SelectItem>
                          <SelectItem value="Anual">Anual</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="grid gap-2">
                      <Label htmlFor="payment_day">Dia de Vencimento</Label>
                      <Input
                        id="payment_day"
                        type="number"
                        min="1"
                        max="31"
                        value={formData.payment_day}
                        onChange={(e) => setFormData(prev => ({ ...prev, payment_day: e.target.value }))}
                        placeholder="10"
                        className="bg-background border-input"
                      />
                      <p className="text-xs text-muted-foreground">
                        Dia do mês para vencimento das cobranças (1-31)
                      </p>
                    </div>
                  </div>

                  <div className="grid gap-2">
                    <Label htmlFor="monthly_value_info">Valor Mensal</Label>
                    <Input
                      id="monthly_value_info"
                      type="number"
                      step="0.01"
                      value={formData.monthly_value}
                      onChange={(e) => setFormData(prev => ({ ...prev, monthly_value: e.target.value }))}
                      placeholder="0,00"
                      className="bg-background border-input"
                    />
                    <p className="text-xs text-muted-foreground">
                      Este valor será usado para gerar cobranças automáticas
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
                    <div className="grid gap-2">
                      <Label htmlFor="contract_start_date">Início do Contrato</Label>
                      <Input
                        id="contract_start_date"
                        type="date"
                        value={formData.contract_start_date}
                        onChange={(e) => setFormData(prev => ({ ...prev, contract_start_date: e.target.value }))}
                        className="bg-background border-input"
                      />
                    </div>

                    <div className="grid gap-2">
                      <Label htmlFor="contract_end_date">Fim do Contrato</Label>
                      <Input
                        id="contract_end_date"
                        type="date"
                        value={formData.contract_end_date}
                        onChange={(e) => setFormData(prev => ({ ...prev, contract_end_date: e.target.value }))}
                        className="bg-background border-input"
                      />
                    </div>

                    <div className="grid gap-2">
                      <Label htmlFor="renewal_date">Data de Renovação</Label>
                      <Input
                        id="renewal_date"
                        type="date"
                        value={formData.renewal_date}
                        onChange={(e) => setFormData(prev => ({ ...prev, renewal_date: e.target.value }))}
                        className="bg-background border-input"
                      />
                    </div>
                  </div>

                  <div className="grid gap-2">
                    <Label htmlFor="contract_status">Status do Contrato</Label>
                    <Select
                      value={formData.contract_status}
                      onValueChange={(value) => setFormData(prev => ({ ...prev, contract_status: value }))}
                    >
                      <SelectTrigger className="bg-background border-input">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Ativo">Ativo</SelectItem>
                        <SelectItem value="Pausado">Pausado</SelectItem>
                        <SelectItem value="Perdido">Cancelado</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="grid gap-2">
                    <div className="flex items-center justify-between">
                      <Label>Serviços contratados</Label>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setServices((prev) => [...prev, { name: CRM_SERVICES[0], kind: 'recorrente', value: 0 }])}
                      >
                        <Plus className="h-3 w-3 mr-1" /> Serviço
                      </Button>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Recorrente = cobrado todo mês. Específico = trabalho pontual (projeto, site, gravação).
                    </p>
                    {services.map((svc, i) => (
                      <div key={i} className="rounded-lg border border-border bg-secondary/30 p-2 space-y-2">
                        <div className="flex gap-2">
                          <Select
                            value={svc.name}
                            onValueChange={(v) => setServices((prev) => prev.map((s, j) => (j === i ? { ...s, name: v } : s)))}
                          >
                            <SelectTrigger className="bg-background border-input flex-1">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {CRM_SERVICES.map((n) => (
                                <SelectItem key={n} value={n}>{n}</SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            onClick={() => setServices((prev) => prev.filter((_, j) => j !== i))}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <Select
                            value={svc.kind}
                            onValueChange={(v) => setServices((prev) => prev.map((s, j) => (j === i ? { ...s, kind: v as ClientService['kind'] } : s)))}
                          >
                            <SelectTrigger className="bg-background border-input">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="recorrente">Recorrente</SelectItem>
                              <SelectItem value="especifico">Específico</SelectItem>
                            </SelectContent>
                          </Select>
                          <Input
                            type="number"
                            step="0.01"
                            placeholder="Valor (R$)"
                            value={svc.value || ''}
                            onChange={(e) => setServices((prev) => prev.map((s, j) => (j === i ? { ...s, value: parseFloat(e.target.value) || 0 } : s)))}
                            className="bg-background border-input"
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </TabsContent>

            <TabsContent value="whatsapp" className="space-y-4 mt-4">
              {/* Instâncias WhatsApp */}
              <div className="rounded-lg border border-border bg-secondary/30 p-4">
                <div className="flex items-center justify-between mb-3">
                  <div>
                    <h4 className="font-medium flex items-center gap-2">
                      <Smartphone className="h-4 w-4" />
                      Instâncias WhatsApp
                    </h4>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Conecte as instâncias Evolution API deste cliente.
                    </p>
                  </div>
                </div>

                {/* Lista de instâncias salvas */}
                {instances.length > 0 && (
                  <div className="space-y-2 mb-4">
                    {instances.map((inst, idx) => (
                      <div key={idx} className="flex items-center justify-between bg-background rounded-md border border-border px-3 py-2 gap-2">
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-medium text-sm truncate">{inst.instance_name || 'Sem nome'}</span>
                            {inst.is_primary && (
                              <span className="text-xs bg-primary/10 text-primary px-1.5 py-0.5 rounded-full">Principal</span>
                            )}
                            <span className={`text-xs px-1.5 py-0.5 rounded-full ${
                              inst.status === 'connected' ? 'bg-success/10 text-success' :
                              inst.status === 'disconnected' ? 'bg-destructive/10 text-destructive' :
                              'bg-muted text-muted-foreground'
                            }`}>{inst.status}</span>
                          </div>
                          <p className="text-xs text-muted-foreground truncate">{inst.phone_number || inst.evolution_instance_id}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setInstances(prev => prev.filter((_, i) => i !== idx))}
                          className="text-destructive hover:text-destructive/80 p-1 rounded hover:bg-destructive/10 shrink-0"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {/* Formulário para adicionar nova instância */}
                <div className="border border-dashed border-border rounded-md p-3 space-y-3">
                  <p className="text-xs font-medium text-muted-foreground">Adicionar nova instância</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div className="grid gap-1.5">
                      <Label className="text-xs">Nome da Instância</Label>
                      <Input
                        value={newInstance.instance_name}
                        onChange={(e) => setNewInstance(prev => ({ ...prev, instance_name: e.target.value }))}
                        placeholder="Ex: impulsionai-cliente"
                        className="bg-background border-input h-8 text-sm"
                      />
                    </div>
                    <div className="grid gap-1.5">
                      <Label className="text-xs">Número de Telefone</Label>
                      <Input
                        value={newInstance.phone_number}
                        onChange={(e) => setNewInstance(prev => ({ ...prev, phone_number: e.target.value }))}
                        placeholder="5511999999999"
                        className="bg-background border-input h-8 text-sm"
                      />
                    </div>
                    <div className="grid gap-1.5">
                      <Label className="text-xs">ID Evolution (instance ID)</Label>
                      <Input
                        value={newInstance.evolution_instance_id}
                        onChange={(e) => setNewInstance(prev => ({ ...prev, evolution_instance_id: e.target.value }))}
                        placeholder="ID da instância na Evolution API"
                        className="bg-background border-input h-8 text-sm"
                      />
                    </div>
                    <div className="grid gap-1.5">
                      <Label className="text-xs">Pixel de Mensagem</Label>
                      <Input
                        value={newInstance.pixel_mensagem}
                        onChange={(e) => setNewInstance(prev => ({ ...prev, pixel_mensagem: e.target.value }))}
                        placeholder="ID do pixel de mensagem"
                        className="bg-background border-input h-8 text-sm"
                      />
                    </div>
                    <div className="grid gap-1.5">
                      <Label className="text-xs">Status</Label>
                      <Select
                        value={newInstance.status}
                        onValueChange={(v) => setNewInstance(prev => ({ ...prev, status: v as WhatsAppInstance['status'] }))}
                      >
                        <SelectTrigger className="bg-background border-input h-8 text-sm">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="connected">Conectado</SelectItem>
                          <SelectItem value="disconnected">Desconectado</SelectItem>
                          <SelectItem value="pending">Pendente</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                  <div className="flex items-center justify-between">
                    <label className="flex items-center gap-2 text-sm cursor-pointer">
                      <input
                        type="checkbox"
                        checked={newInstance.is_primary}
                        onChange={(e) => setNewInstance(prev => ({ ...prev, is_primary: e.target.checked }))}
                        className="rounded"
                      />
                      Instância principal
                    </label>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        if (!newInstance.instance_name) return
                        setInstances(prev => [...prev, newInstance])
                        setNewInstance({ instance_name: '', phone_number: '', evolution_instance_id: '', pixel_mensagem: '', status: 'pending', is_primary: false })
                      }}
                      className="gap-1.5"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Adicionar
                    </Button>
                  </div>
                </div>
              </div>

              {/* Grupo WhatsApp */}
              <div className="rounded-lg border border-border bg-secondary/30 p-4">
                <h4 className="font-medium mb-3">Grupo do WhatsApp</h4>
                <div className="grid gap-4">
                  <div className="grid gap-2">
                    <Label htmlFor="whatsapp_group_name">Nome do Grupo</Label>
                    <Input
                      id="whatsapp_group_name"
                      value={formData.whatsapp_group_name}
                      onChange={(e) => setFormData(prev => ({ ...prev, whatsapp_group_name: e.target.value }))}
                      placeholder="Ex: Marketing - Cliente X"
                      className="bg-secondary border-border"
                    />
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="whatsapp_group_id">ID do Grupo</Label>
                    <Input
                      id="whatsapp_group_id"
                      value={formData.whatsapp_group_id}
                      onChange={(e) => setFormData(prev => ({ ...prev, whatsapp_group_id: e.target.value }))}
                      placeholder="ID do grupo no WhatsApp"
                      className="bg-secondary border-border"
                    />
                  </div>
                </div>
              </div>
            </TabsContent>

            <TabsContent value="ads" className="space-y-4 mt-4">
              <div className="rounded-lg border border-border bg-secondary/30 p-4">
                <h4 className="font-medium mb-3">Meta Ads (Facebook/Instagram)</h4>
                <p className="text-sm text-muted-foreground mb-4">
                  Configure as contas de anúncios do Meta Business.
                </p>
                
                <div className="grid gap-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                    <div className="grid gap-2">
                      <Label htmlFor="ad_account_name">Nome da Conta de Anúncios</Label>
                      <div className="relative">
                        <Input
                          id="ad_account_name"
                          autoComplete="off"
                          value={formData.ad_account_name}
                          onFocus={() => {
                            setAdField('name')
                            loadAdAccounts()
                          }}
                          onBlur={() => setTimeout(() => setAdField(null), 150)}
                          onChange={(e) => {
                            setFormData(prev => ({ ...prev, ad_account_name: e.target.value }))
                            setAdField('name')
                          }}
                          placeholder="Digite para buscar nas suas contas"
                          className="bg-secondary border-border"
                        />
                        {renderAdSuggestions('name')}
                      </div>
                    </div>

                    <div className="grid gap-2">
                      <Label htmlFor="ad_account_id">ID da Conta de Anúncios</Label>
                      <div className="relative">
                        <Input
                          id="ad_account_id"
                          autoComplete="off"
                          value={formData.ad_account_id}
                          onFocus={() => {
                            setAdField('id')
                            loadAdAccounts()
                          }}
                          onBlur={() => setTimeout(() => setAdField(null), 150)}
                          onChange={(e) => {
                            setFormData(prev => ({ ...prev, ad_account_id: e.target.value }))
                            setAdField('id')
                          }}
                          placeholder="act_XXXXXXXXX"
                          className="bg-secondary border-border"
                        />
                        {renderAdSuggestions('id')}
                      </div>
                    </div>
                  </div>

                  <div className="grid gap-2">
                    <Label htmlFor="business_manager_id">ID do Business Manager</Label>
                    <Input
                      id="business_manager_id"
                      value={formData.business_manager_id}
                      onChange={(e) => setFormData(prev => ({ ...prev, business_manager_id: e.target.value }))}
                      placeholder="XXXXXXXXXXXXXXXXX"
                      className="bg-secondary border-border"
                    />
                  </div>
                </div>
              </div>

              <div className="rounded-lg border border-border bg-secondary/30 p-4">
                <h4 className="font-medium mb-3 flex items-center gap-2">
                  <Instagram className="h-4 w-4" />
                  Instagram
                </h4>
                <p className="text-sm text-muted-foreground mb-4">
                  Adicione uma ou mais contas do Instagram deste cliente.
                </p>

                {instagramAccounts.length > 0 && (
                  <div className="grid gap-2 mb-4">
                    {instagramAccounts.map((account, idx) => (
                      <div
                        key={idx}
                        className="flex items-center justify-between gap-3 rounded-md border border-border bg-secondary p-3"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-medium truncate">{account.username || '(sem username)'}</p>
                          <p className="text-xs text-muted-foreground truncate">ID: {account.account_id || '—'}</p>
                        </div>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="shrink-0 text-destructive hover:text-destructive"
                          onClick={() => setInstagramAccounts(prev => prev.filter((_, i) => i !== idx))}
                        >
                          <Trash2 className="h-4 w-4" />
                          <span className="sr-only">Remover conta</span>
                        </Button>
                      </div>
                    ))}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                  <div className="grid gap-2">
                    <Label htmlFor="instagram_username">Username</Label>
                    <div className="flex gap-2">
                      <div className="relative flex-1">
                      <Input
                        id="instagram_username"
                        autoComplete="off"
                        value={newInstagram.username}
                        onFocus={() => {
                          setShowSuggestions(true)
                          loadConnected()
                        }}
                        onBlur={() => setTimeout(() => setShowSuggestions(false), 150)}
                        onChange={(e) => {
                          setNewInstagram(prev => ({ ...prev, username: e.target.value, account_id: '' }))
                          setIgMessage(null)
                          setShowSuggestions(true)
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault()
                            if (newInstagram.username.trim()) findInstagramId()
                          }
                        }}
                        placeholder="@usuario"
                        className="bg-secondary border-border"
                      />
                      {showSuggestions && (
                        <div className="absolute left-0 right-0 top-full z-50 mt-1 max-h-64 overflow-y-auto rounded-md border border-border bg-popover p-1 shadow-md">
                          {connectedState === 'loading' && (
                            <p className="flex items-center gap-2 px-2 py-2 text-xs text-muted-foreground">
                              <Loader2 className="h-3 w-3 animate-spin" /> Carregando contas conectadas...
                            </p>
                          )}
                          {connectedState === 'erro' && (
                            <p className="px-2 py-2 text-xs text-muted-foreground">
                              Não consegui listar as contas conectadas. Use o botão Buscar ID.
                            </p>
                          )}
                          {connectedState === 'ok' && suggestions.length === 0 && (
                            <p className="px-2 py-2 text-xs text-muted-foreground">
                              Nenhuma conta conectada parecida. Clique em Buscar ID para procurar no Instagram.
                            </p>
                          )}
                          {suggestions.length > 0 && (
                            <p className="px-2 pb-1 pt-1.5 text-[11px] uppercase tracking-wide text-muted-foreground">
                              Contas já conectadas
                            </p>
                          )}
                          {suggestions.map((a) => (
                            <button
                              key={a.id}
                              type="button"
                              onMouseDown={(e) => e.preventDefault()}
                              onClick={() => pickSuggestion(a)}
                              className="flex w-full flex-col rounded-sm px-2 py-1.5 text-left hover:bg-accent"
                            >
                              <span className="text-sm font-medium">@{a.username || a.id}</span>
                              <span className="text-xs text-muted-foreground">
                                {a.page || a.name}
                                {a.followers != null && ` · ${new Intl.NumberFormat('pt-BR').format(a.followers)} seguidores`}
                              </span>
                            </button>
                          ))}
                        </div>
                      )}
                      </div>
                      <Button
                        type="button"
                        variant="outline"
                        className="shrink-0 gap-2"
                        disabled={igLooking || !newInstagram.username.trim()}
                        onClick={findInstagramId}
                      >
                        {igLooking ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
                        Buscar ID
                      </Button>
                    </div>
                  </div>

                  <div className="grid gap-2">
                    <Label htmlFor="instagram_account_id">ID da Conta</Label>
                    <Input
                      id="instagram_account_id"
                      value={newInstagram.account_id}
                      onChange={(e) => setNewInstagram(prev => ({ ...prev, account_id: e.target.value }))}
                      placeholder="ID da conta do Instagram"
                      className="bg-secondary border-border"
                    />
                  </div>
                </div>

                {igMessage && (
                  <p className={`mt-2 text-sm ${igMessage.ok ? 'text-success' : 'text-destructive'}`}>{igMessage.text}</p>
                )}

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="mt-3 gap-2"
                  disabled={igLooking}
                  onClick={async () => {
                    if (!newInstagram.username && !newInstagram.account_id) return
                    let account = newInstagram
                    // Só o @ preenchido: busca o ID antes de adicionar
                    if (account.username && !account.account_id) {
                      const id = await findInstagramId()
                      if (!id) return
                      account = { ...account, account_id: id }
                    }
                    // Guarda o usuário sem o @ (igual ao que já está cadastrado nos outros clientes)
                    account = { ...account, username: account.username.trim().replace(/^@/, '') }
                    setInstagramAccounts(prev => [...prev, account])
                    setNewInstagram({ username: '', account_id: '' })
                    setIgMessage(null)
                  }}
                >
                  <Plus className="h-4 w-4" />
                  Adicionar conta
                </Button>
              </div>

              <div className="rounded-lg border border-border bg-secondary/30 p-4">
                <h4 className="font-medium mb-3">Google Ads</h4>
                <p className="text-sm text-muted-foreground mb-4">
                  Configure a conta do Google Ads.
                </p>
                
                <div className="grid gap-2">
                  <Label htmlFor="google_ads_id">ID da Conta Google Ads</Label>
                  <Input
                    id="google_ads_id"
                    value={formData.google_ads_id}
                    onChange={(e) => setFormData(prev => ({ ...prev, google_ads_id: e.target.value }))}
                    placeholder="XXX-XXX-XXXX"
                    className="bg-secondary border-border"
                  />
                </div>
              </div>
            </TabsContent>
          </Tabs>

          <DialogFooter className="mt-6 gap-2 flex-col sm:flex-row">
            <Button type="button" variant="outline" onClick={() => setOpen(false)} className="w-full sm:w-auto">
              Cancelar
            </Button>
            <Button type="submit" disabled={isPending} className="w-full sm:w-auto">
              {isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {client ? 'Salvar' : 'Criar Cliente'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
