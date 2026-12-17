/**
 * Sesión en curso de un entrenamiento por bloques. Estado serializable (se guarda en localStorage en cada
 * cambio para sobrevivir a que iOS recargue la app) y funciones puras para modificarlo.
 */
import * as C from './clock'
import { dayKey, orderedBlocks, type BlockLog, type BlockStatus, type Workout, type WorkoutLog } from './model'

export interface BlockRun {
  clock: C.Clock
  /** Descanso entre vueltas en curso (bloques `rounds`). */
  rest: C.Clock | null
  roundsDone: number
  status: BlockStatus
  /** Reps anotadas por ítem (una entrada por serie, vuelta o minuto). */
  reps: Record<string, number[]>
  note?: string
}

export interface WorkoutRun {
  id: string
  /** Copia del entrenamiento con los bloques ya ordenados (principales, extra, cierre). */
  workout: Workout
  startedAt: number
  index: number
  blocks: BlockRun[]
}

export function newRun(workout: Workout, id: string, now: number, startAt = 0): WorkoutRun {
  const w = { ...workout, blocks: orderedBlocks(workout) }
  return {
    id,
    workout: w,
    startedAt: now,
    index: Math.max(0, Math.min(startAt, w.blocks.length - 1)),
    blocks: w.blocks.map(() => ({ clock: C.newClock(), rest: null, roundsDone: 0, status: 'pending', reps: {} })),
  }
}

export function mapBlock(run: WorkoutRun, i: number, fn: (b: BlockRun) => BlockRun): WorkoutRun {
  return { ...run, blocks: run.blocks.map((b, j) => (j === i ? fn(b) : b)) }
}

export const toggleClock = (b: BlockRun, now: number): BlockRun => ({ ...b, clock: C.running(b.clock) ? C.pause(b.clock, now) : C.start(b.clock, now) })
export const resetClock = (b: BlockRun): BlockRun => ({ ...b, clock: C.newClock(), rest: null })

/** Termina una vuelta: suma 1 y, si hay descanso entre vueltas, lo inicia (no después de la última). */
export function finishRound(b: BlockRun, rounds: number, restSeconds: number | undefined, now: number): BlockRun {
  const roundsDone = b.roundsDone + 1
  const rest = restSeconds && roundsDone < rounds ? C.start(C.newClock(), now) : null
  // El cronómetro del bloque arranca solo con la primera vuelta si no lo habías iniciado.
  const clock = C.started(b.clock) ? b.clock : C.start(b.clock, now)
  return { ...b, roundsDone, rest, clock }
}

export function addReps(b: BlockRun, itemId: string, n: number): BlockRun {
  return { ...b, reps: { ...b.reps, [itemId]: [...(b.reps[itemId] ?? []), n] } }
}
export function removeReps(b: BlockRun, itemId: string, index: number): BlockRun {
  const list = (b.reps[itemId] ?? []).filter((_, i) => i !== index)
  return { ...b, reps: { ...b.reps, [itemId]: list } }
}

export function setStatus(b: BlockRun, status: BlockStatus, now: number): BlockRun {
  return { ...b, status, clock: C.pause(b.clock, now), rest: null }
}

/** Convierte la sesión en el registro del historial. */
export function toLog(run: WorkoutRun, exerciseNames: Map<string, string>, now: number): WorkoutLog {
  const blocks: BlockLog[] = run.workout.blocks.map((b, i) => {
    const r = run.blocks[i]
    const hasData = r.roundsDone > 0 || Object.values(r.reps).some((x) => x.length) || C.elapsed(r.clock, now) > 0
    return {
      blockId: b.id,
      name: b.name,
      type: b.type,
      role: b.role,
      status: r.status === 'pending' && hasData ? 'done' : r.status,
      roundsDone: r.roundsDone,
      elapsedMs: Math.round(C.elapsed(r.clock, now)),
      note: r.note,
      items: b.items.map((it) => ({ itemId: it.id, exerciseId: it.exerciseId, name: exerciseNames.get(it.exerciseId) ?? it.exerciseId, dose: it.dose, reps: r.reps[it.id] ?? [] })),
    }
  })
  return {
    id: run.id,
    workoutId: run.workout.id,
    workoutName: run.workout.name,
    icon: run.workout.icon,
    color: run.workout.color,
    date: dayKey(run.startedAt),
    startedAt: run.startedAt,
    endedAt: now,
    durationMs: now - run.startedAt,
    blocks,
    snapshot: run.workout,
  }
}

/** Último registro de cada bloque (por id) en sesiones anteriores del mismo entrenamiento. */
export function lastBlockLogs(logs: WorkoutLog[]): Map<string, BlockLog> {
  const out = new Map<string, BlockLog>()
  for (const l of [...logs].sort((a, b) => b.startedAt - a.startedAt)) for (const b of l.blocks) if (b.status !== 'pending' && !out.has(b.blockId)) out.set(b.blockId, b)
  return out
}
