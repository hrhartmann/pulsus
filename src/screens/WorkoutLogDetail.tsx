import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { useLocation, useParams } from 'wouter'
import { Button, Confirm, IconBadge, Ico, IconButton, TopBar } from '../components/ui'
import { db } from '../db/db'
import { clock, shortDate, time } from '../lib/format'
import { TYPE_INFO } from '../workout/model'

/** Detalle de una sesión por bloques: qué hiciste en cada bloque y las reps anotadas. */
export function WorkoutLogDetail() {
  const { id } = useParams<{ id: string }>()
  const [, navigate] = useLocation()
  const log = useLiveQuery(() => db.workoutLogs.get(id), [id])
  const [confirm, setConfirm] = useState(false)
  if (!log) return null
  const done = log.blocks.filter((b) => b.status === 'done').length

  return (
    <div className="min-h-dvh pb-16">
      <TopBar
        title="Sesión"
        left={
          <IconButton label="Volver" onClick={() => navigate('/historial')}>
            {Ico.back}
          </IconButton>
        }
      />
      <div className="mx-auto max-w-lg px-4 pt-5">
        <div className="flex items-center gap-4">
          <IconBadge icon={log.icon} colorKey={log.color} size={60} />
          <div className="min-w-0">
            <div className="font-display text-3xl leading-tight font-bold tracking-wide uppercase">{log.workoutName}</div>
            <div className="text-muted">
              {shortDate(log.startedAt)} · {time(log.startedAt)} – {time(log.endedAt)}
            </div>
          </div>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-2">
          <div className="rounded-2xl bg-surface p-3 text-center">
            <div className="tabular font-display text-3xl font-bold">{clock(log.durationMs / 1000)}</div>
            <div className="text-xs text-muted">duración</div>
          </div>
          <div className="rounded-2xl bg-surface p-3 text-center">
            <div className="tabular font-display text-3xl font-bold">
              {done}/{log.blocks.length}
            </div>
            <div className="text-xs text-muted">bloques hechos</div>
          </div>
        </div>

        <div className="mt-6 space-y-2">
          {log.blocks.map((b) => (
            <div key={b.blockId} className={`rounded-2xl bg-surface p-4 ${b.status === 'done' ? '' : 'opacity-55'}`}>
              <div className="flex items-center gap-2">
                <span>{TYPE_INFO[b.type].icon}</span>
                <span className="flex-1 font-semibold">{b.name}</span>
                <span className="text-xs text-muted">
                  {b.status === 'done' ? '✓ hecho' : b.status === 'skipped' ? '↷ saltado' : 'sin hacer'}
                  {b.elapsedMs > 0 && ` · ${clock(b.elapsedMs / 1000)}`}
                </span>
              </div>
              {(b.type === 'rounds' || b.type === 'amrap') && b.roundsDone > 0 && (
                <div className="mt-1 text-sm text-muted">
                  {b.roundsDone} vuelta{b.roundsDone === 1 ? '' : 's'}
                </div>
              )}
              <div className="mt-2 space-y-1 text-sm">
                {b.items.map((it) => (
                  <div key={it.itemId} className="flex gap-3">
                    <span className="min-w-0 flex-1 truncate">{it.name}</span>
                    <span className="text-faint">{it.dose}</span>
                    {it.reps.length > 0 && <span className="tabular font-semibold text-accent">{it.reps.join(' · ')}</span>}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>

        <Button variant="danger" className="mt-6 w-full" onClick={() => setConfirm(true)}>
          {Ico.trash} Borrar del historial
        </Button>
      </div>
      <Confirm
        open={confirm}
        danger
        title="¿Borrar esta sesión?"
        message="El día queda marcado en el calendario; puedes desmarcarlo ahí."
        confirmLabel="Borrar"
        onConfirm={async () => {
          await db.workoutLogs.delete(log.id)
          navigate('/historial', { replace: true })
        }}
        onCancel={() => setConfirm(false)}
      />
    </div>
  )
}
