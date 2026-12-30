'use client'

import { useState, useEffect, useTransition } from 'react'
import Link from 'next/link'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Search, Eye, Loader2, Pencil, Trash2 } from 'lucide-react'
import { getUsers, deleteUser, type User } from '@/lib/data/users'
import { CollaboratorFormDialog } from './collaborator-form-dialog'
import { FilterPill, PillRow, StatusTag, SummaryStrip } from '@/components/shared/screen-kit'
import { DeleteDialog } from '@/components/shared/delete-dialog'
import { cn } from '@/lib/utils'

const areaColors: Record<string, string> = {
  'Arte': 'bg-chart-3/10 text-chart-3 border-chart-3/20',
  'Vídeo': 'bg-chart-2/10 text-chart-2 border-chart-2/20',
  'Tráfego': 'bg-primary/10 text-primary border-primary/20',
  'Comunicação': 'bg-chart-4/10 text-chart-4 border-chart-4/20',
}

const statusColors = {
  Ativo: 'bg-success/10 text-success border-success/20',
  Inativo: 'bg-muted text-muted-foreground border-muted',
}

const roleLabels = {
  Admin: 'Administrador',
  Gestor: 'Gestor',
  Colaborador: 'Colaborador',
}

export function CollaboratorsTable() {
  const [users, setUsers] = useState<User[]>([])
  const [searchQuery, setSearchQuery] = useState('')
  const [areaFilter, setAreaFilter] = useState<string>('all')
  const [statusFilter, setStatusFilter] = useState<string>('all')
  const [isPending, startTransition] = useTransition()
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    loadUsers()
  }, [])

  useEffect(() => {
    const timeout = setTimeout(() => {
      loadUsers()
    }, 300)
    return () => clearTimeout(timeout)
  }, [searchQuery, areaFilter, statusFilter])

  async function loadUsers() {
    startTransition(async () => {
      try {
        const data = await getUsers({
          area: areaFilter,
          status: statusFilter,
          search: searchQuery,
        })
        setUsers(data)
      } catch (error) {
        console.error('[v0] Error loading users:', error)
      } finally {
        setIsLoading(false)
      }
    })
  }

  const activeCount = users.filter((u) => u.status === 'Ativo').length

  const getInitials = (name: string) => {
    return name.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase()
  }

  if (isLoading) {
    return (
      <Card className="bg-card border-border">
        <CardContent className="p-6 flex items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        </CardContent>
      </Card>
    )
  }

  return (
    <>
      <SummaryStrip
        columns={3}
        items={[
          { label: 'Ativos', value: activeCount },
          { label: 'Inativos', value: users.length - activeCount },
          { label: 'Total', value: users.length },
        ]}
      />

      {/* Filters */}
          <div className="flex flex-col gap-3 md:flex-row md:items-center">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                type="search"
                placeholder="Buscar por nome..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9 bg-secondary border-border text-sm"
              />
            </div>
            <PillRow>
              <FilterPill
                label="Área"
                value={areaFilter}
                onChange={setAreaFilter}
                options={[{ value: 'all', label: 'Todas as áreas' }, ...['Arte', 'Vídeo', 'Tráfego', 'Comunicação'].map((area) => ({ value: area, label: area }))]}
              />
              <FilterPill
                label="Status"
                value={statusFilter}
                onChange={setStatusFilter}
                options={[
                  { value: 'all', label: 'Todos os status' },
                  { value: 'Ativo', label: 'Ativo' },
                  { value: 'Inativo', label: 'Inativo' },
                ]}
              />
            </PillRow>
          </div>

      {/* Collaborators table */}
      <div>
        <div className="mb-2 flex items-center justify-between gap-4">
          <h2 className="flex items-center gap-2 text-base font-bold">
            Equipe ({users.length})
            {isPending && <Loader2 className="h-4 w-4 animate-spin" />}
          </h2>
          <CollaboratorFormDialog onSuccess={loadUsers} />
        </div>
          {users.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              Nenhum colaborador encontrado
            </div>
          ) : (
            <>
            {/* Celular */}
            <ul className="divide-y divide-border sm:hidden">
              {users.map((user) => (
                <li key={user.id} className="flex min-h-16 items-center gap-3 py-2">
                  <Link href={`/colaboradores/${user.id}`} className="flex min-w-0 flex-1 items-center gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-semibold text-primary-foreground">
                      {getInitials(user.name)}
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate font-semibold">{user.name}</span>
                      <span className="block truncate text-sm text-muted-foreground">
                        {roleLabels[user.role]}{user.area ? `, ${user.area}` : ''}
                      </span>
                    </span>
                  </Link>
                  <StatusTag tone={user.status === 'Ativo' ? 'success' : 'neutral'}>{user.status}</StatusTag>
                  <div className="-mr-2 flex shrink-0">
                    <CollaboratorFormDialog
                      user={user}
                      onSuccess={loadUsers}
                      trigger={
                        <Button variant="ghost" size="icon" aria-label={`Editar ${user.name}`}>
                          <Pencil className="h-4 w-4" />
                        </Button>
                      }
                    />
                    <DeleteDialog
                      title="Excluir Colaborador"
                      description={`Tem certeza que deseja excluir "${user.name}"? Esta ação não pode ser desfeita.`}
                      onConfirm={() => deleteUser(user.id)}
                      onSuccess={loadUsers}
                      trigger={
                        <Button variant="ghost" size="icon" className="text-destructive hover:text-destructive" aria-label={`Excluir ${user.name}`}>
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      }
                    />
                  </div>
                </li>
              ))}
            </ul>

            <div className="hidden overflow-x-auto rounded-2xl border bg-card sm:block">
            <Table>
              <TableHeader>
                <TableRow className="border-border hover:bg-transparent">
                  <TableHead>Colaborador</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>Função</TableHead>
                  <TableHead>Área</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {users.map((user) => (
                  <TableRow key={user.id} className="border-border">
                    <TableCell>
                      <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary text-primary-foreground text-sm font-medium">
                          {getInitials(user.name)}
                        </div>
                        <span className="font-medium">{user.name}</span>
                      </div>
                    </TableCell>
                    <TableCell className="text-muted-foreground">{user.email}</TableCell>
                    <TableCell>
                      <Badge variant="secondary">{roleLabels[user.role]}</Badge>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1">
                        {user.area ? (
                          <Badge variant="outline" className={cn(areaColors[user.area])}>
                            {user.area}
                          </Badge>
                        ) : (
                          <span className="text-muted-foreground">-</span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline" className={cn(statusColors[user.status])}>
                        {user.status}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1">
                        <Link href={`/colaboradores/${user.id}`}>
                          <Button variant="ghost" size="sm">
                            <Eye className="h-4 w-4" />
                          </Button>
                        </Link>
                        <CollaboratorFormDialog
                          user={user}
                          onSuccess={loadUsers}
                          trigger={
                            <Button variant="ghost" size="sm">
                              <Pencil className="h-4 w-4" />
                            </Button>
                          }
                        />
                        <DeleteDialog
                          title="Excluir Colaborador"
                          description={`Tem certeza que deseja excluir "${user.name}"? Esta ação não pode ser desfeita.`}
                          onConfirm={() => deleteUser(user.id)}
                          onSuccess={loadUsers}
                          trigger={
                            <Button variant="ghost" size="sm" className="text-destructive hover:text-destructive hover:bg-destructive/10">
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          }
                        />
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            </div>
            </>
          )}
      </div>
    </>
  )
}
