'use client'

import { format, isSameDay, isSameMonth, isToday } from 'date-fns'
import { DndContext, PointerSensor, useDraggable, useDroppable, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core'
import { cn } from '@/lib/utils'
import type { CalendarItem } from '@/lib/data/calendar'
import { EVENT_TYPES } from './calendar-meta'

interface Props {
  days: Date[]
  month: Date
  items: CalendarItem[]
  tall?: boolean
  maxPerDay: number
  onDayClick: (d: Date) => void
  onItemClick: (i: CalendarItem) => void
  onMove: (id: string, newStart: string) => void
}

function Chip({ item, onClick }: { item: CalendarItem; onClick: () => void }) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: item.id,
    disabled: item.source !== 'manual',
  })
  const color = EVENT_TYPES[item.type]?.color || '#888'
  return (
    <button
      type="button"
      ref={setNodeRef}
      {...listeners}
      {...attributes}
      onClick={(e) => { e.stopPropagation(); onClick() }}
      style={{
        borderLeftColor: color,
        background: `${color}22`,
        transform: transform ? `translate(${transform.x}px, ${transform.y}px)` : undefined,
        zIndex: isDragging ? 50 : undefined,
      }}
      className={cn(
        'block w-full truncate rounded border-l-[3px] px-1.5 py-1 text-left text-[11px] leading-tight touch-none',
        item.status === 'concluido' && 'line-through opacity-50',
        isDragging && 'shadow-lg',
      )}
      title={`${item.title}${item.client_name ? ' · ' + item.client_name : ''}`}
    >
      {!item.all_day && <span className="mr-1 opacity-70">{format(new Date(item.date), 'HH:mm')}</span>}
      {item.title}
      {item.client_name && <span className="opacity-60"> · {item.client_name}</span>}
    </button>
  )
}

function Cell({ day, month, items, tall, maxPerDay, onDayClick, onItemClick }:
  Pick<Props, 'month' | 'items' | 'tall' | 'maxPerDay' | 'onDayClick' | 'onItemClick'> & { day: Date }) {
  const { setNodeRef, isOver } = useDroppable({ id: format(day, 'yyyy-MM-dd') })
  const list = items.filter((i) => isSameDay(new Date(i.date), day))
  return (
    <div
      ref={setNodeRef}
      onClick={() => onDayClick(day)}
      className={cn(
        'cursor-pointer space-y-1 border-b border-r p-1.5 transition-colors',
        tall ? 'min-h-[320px]' : 'min-h-[110px]',
        !isSameMonth(day, month) && 'bg-muted/40 text-muted-foreground',
        isOver && 'bg-primary/10',
      )}
    >
      <div className={cn('flex h-6 w-6 items-center justify-center rounded-full text-xs font-medium',
        isToday(day) && 'bg-primary text-primary-foreground')}>
        {format(day, 'd')}
      </div>
      {list.slice(0, maxPerDay).map((i) => (
        <Chip key={i.id} item={i} onClick={() => onItemClick(i)} />
      ))}
      {list.length > maxPerDay && (
        <div className="px-1 text-[10px] text-muted-foreground">+{list.length - maxPerDay} mais</div>
      )}
    </div>
  )
}

export function CalendarGrid({ days, month, items, tall, maxPerDay, onDayClick, onItemClick, onMove }: Props) {
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }))

  const handleDragEnd = (e: DragEndEvent) => {
    if (!e.over) return
    const item = items.find((x) => x.id === e.active.id)
    if (!item || item.source !== 'manual') return
    const target = String(e.over.id)
    const old = new Date(item.date)
    if (format(old, 'yyyy-MM-dd') === target) return
    const [y, m, d] = target.split('-').map(Number)
    const nd = new Date(old)
    nd.setFullYear(y, m - 1, d)
    onMove(item.id, nd.toISOString())
  }

  return (
    <DndContext sensors={sensors} onDragEnd={handleDragEnd}>
      <div className="overflow-hidden rounded-xl border bg-card">
        <div className="grid grid-cols-7 border-b bg-muted/50">
          {['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'].map((d) => (
            <div key={d} className="py-2 text-center text-xs text-muted-foreground">{d}</div>
          ))}
        </div>
        <div className="grid grid-cols-7 border-l">
          {days.map((day) => (
            <Cell key={day.toISOString()} day={day} month={month} items={items} tall={tall}
              maxPerDay={maxPerDay} onDayClick={onDayClick} onItemClick={onItemClick} />
          ))}
        </div>
      </div>
    </DndContext>
  )
}
