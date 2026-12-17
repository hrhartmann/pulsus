import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect } from 'react'
import { useLocation, useParams } from 'wouter'
import { unlockAudio } from '../audio/audio'
import { Button, IconBadge, Ico, IconButton, TopBar } from '../components/ui'
import { db, newId } from '../db/db'
import { color } from '../lib/colors'
import { loadActiveWorkout, saveActiveWorkout } from '../workout/active'
import { TYPE_INFO, blockFormat, blockLogSummary, blockMinutes, orderedBlocks, workoutMinutes, type WorkoutBlock } from '../workout/model'
import { lastBlockLogs, newRun } from '../workout/session'
import type { Exercise } from '../types'

/** Vista general: todas las tarjetas de bloque de un vistazo. `/entreno/:id/empezar` arranca la sesión directo. */
export function WorkoutOverview() {
  const { id, action } = useParams<{ id: string; action?: string }>()
  const [, navigate] = useLocation()
  const workout = useLiveQuery(() => db.workouts.get(id), [id])
  const exercises = useLiveQuery(() => db.exercises.toArray(), [])
  const logs = useLiveQuery(() => db.workoutLogs.where('workoutId').equals(id).toArray(), [id])
  const active = loadActiveWorkout()

  const start = (blockIndex = 0) => {
    if (!workout) return
    unlockAudio()
    const current = loadActiveWorkout()
    if (current && current.workout.id === workout.id) {
      saveActiveWorkout({ ...current, index: blockIndex })
    } else {
      saveActiveWorkout(newRun(workout, newId(), Date.now(), blockIndex))
    }
    navigate('/sesion')
  }

  useEffect(() => {
    if (action === 'empezar' && workout) start(0)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [action, workout])

  if (workout === undefined || !exercises) return null
  if (!workout) {
    navigate('/', { replace: true })
    return null
  }
  const exMap = new Map(exercises.map((e) => [e.id, e]))
  const last = lastBlockLogs(logs ?? [])
  const mins = workoutMinutes(workout)
  const blocks = orderedBlocks(workout)
  const c = color(workout.color)
  const isActive = active?.workout.id === workout.id
  const otherActive = active && !isActive

  return (
    <div className="min-h-dvh pb-36">
      <TopBar
        title={workout.name}
        left={
          <IconButton label="Volver" onClick={() => navigate('/')}>
            {Ico.back}
          </IconButton>
        }
      />
      <div className="mx-auto max-w-lg px-4 pt-5">
        <div className="flex items-center gap-4">
          <IconBadge icon={workout.icon} colorKey={workout.color} size={64} />
          <div className="min-w-0">
            <div className="font-display text-3xl leading-tight font-bold tracking-wide uppercase">{workout.name}</div>
            {workout.description && <div className="text-sm text-muted">{workout.description}</div>}
          </div>
        </div>
        <div className="mt-3 flex flex-wrap gap-2 text-sm">
          <span className="rounded-full bg-surface px-3 py-1">⏱ ~{mins.main} min</span>
          {mins.withOptional > mins.main && <span className="rounded-full bg-surface px-3 py-1 text-muted">~{mins.withOptional} min con extra</span>}
          <span className="rounded-full bg-surface px-3 py-1 text-muted">{blocks.length} bloques</span>
        </div>

        <div className="mt-6 space-y-2.5">
          {blocks.map((b, i) => {
            const header = b.role !== 'main' && b.role !== blocks[i - 1]?.role ? (b.role === 'optional' ? 'Extra' : 'Cierre') : null
            return (
              <div key={b.id}>
                {header && <h2 className="mt-5 mb-2 font-display text-lg font-bold tracking-wide text-muted uppercase">{header}</h2>}
                <BlockCard block={b} exMap={exMap} accent={c.solid} lastSummary={last.get(b.id) ? blockLogSummary(last.get(b.id)!) : undefined} onClick={() => start(i)} />
              </div>
            )
          })}
        </div>
      </div>

      <div className="pb-safe fixed inset-x-0 bottom-0 z-20 border-t border-line bg-bg px-4 pt-3">
        {otherActive && <p className="mx-auto mb-2 max-w-lg text-center text-xs text-amber-300">Tienes “{active.workout.name}” en curso: empezar este lo reemplaza.</p>}
        <Button className="mx-auto w-full max-w-lg text-lg" onClick={() => start(isActive ? active.index : 0)}>
          {Ico.play} {isActive ? 'Continuar' : 'Empezar'}
        </Button>
      </div>
    </div>
  )
}

function BlockCard({
  block,
  exMap,
  accent,
  lastSummary,
  onClick,
}: {
  block: WorkoutBlock
  exMap: Map<string, Exercise>
  accent: string
  lastSummary?: string
  onClick: () => void
}) {
  const m = blockMinutes(block)
  const dim = block.role === 'optional'
  return (
    <button type="button" onClick={onClick} className={`press block w-full rounded-3xl border border-line bg-surface p-4 text-left ${dim ? 'opacity-75' : ''}`}>
      <div className="flex items-center gap-2">
        <span className="text-lg">{TYPE_INFO[block.type].icon}</span>
        <span className="min-w-0 flex-1 truncate font-display text-xl font-bold tracking-wide uppercase">{block.name}</span>
        <span className="shrink-0 rounded-full px-2.5 py-0.5 text-xs font-bold" style={{ background: `${accent}22`, color: accent }}>
          {blockFormat(block)}
        </span>
      </div>
      <div className="mt-2 space-y-0.5 text-sm">
        {block.items.map((it) => {
          const ex = exMap.get(it.exerciseId)
          return (
            <div key={it.id} className="flex gap-2">
              <span className="w-5 shrink-0 text-center">{ex?.icon.kind === 'emoji' ? ex.icon.value : '•'}</span>
              <span className="min-w-0 flex-1 truncate">{ex?.name ?? it.exerciseId}</span>
              {it.dose && <span className="shrink-0 text-muted">{it.dose}</span>}
            </div>
          )
        })}
      </div>
      {(block.note || m || lastSummary) && (
        <div className="mt-2 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-faint">
          {m !== null && <span>≈ {Math.round(m)} min</span>}
          {block.note && <span>{block.note}</span>}
          {lastSummary && <span className="text-muted">Última vez: {lastSummary}</span>}
        </div>
      )}
    </button>
  )
}
