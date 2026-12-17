/**
 * Entrenamientos por bloques (Pulsus 1.0).
 *
 * Entrenamiento → Bloques → Ítems. La unidad es el BLOQUE: una tarjeta con su propio timer y sus ejercicios.
 * Convive con las rutinas por pasos de la v0 (`Routine`), que siguen funcionando como "Rutinas anteriores".
 */
import type { IconValue } from '../types'

/** Cómo se comporta el timer del bloque. */
export type BlockType = 'free' | 'timed' | 'emom' | 'amrap' | 'rounds' | 'intervals'
/** main: principal · optional: extra · cooldown: cierre. */
export type BlockRole = 'main' | 'optional' | 'cooldown'

export interface WorkoutItem {
  id: string
  exerciseId: string
  /** Dosis en texto libre: "2–3", "8 por pierna", "20–30 s", "Máx". */
  dose: string
  note?: string
}

export interface WorkoutBlock {
  id: string
  name: string
  role: BlockRole
  type: BlockType
  /** timed / emom / amrap: duración total. */
  minutes?: number
  /** rounds: vueltas. intervals: repeticiones de trabajo+descanso. */
  rounds?: number
  /** rounds: descanso entre vueltas (s), lo inicias tú. */
  restBetweenRounds?: number
  /** intervals: segundos de trabajo y de descanso. */
  work?: number
  rest?: number
  /** Para la vista general. Si no viene, se calcula cuando se puede. */
  estimatedMinutes?: number
  note?: string
  items: WorkoutItem[]
}

export interface Workout {
  id: string
  name: string
  description?: string
  icon: IconValue
  color: string
  blocks: WorkoutBlock[]
  createdAt: number
  updatedAt: number
}

export type Weekday = 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun'
export const WEEKDAYS: Weekday[] = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']
export const WEEKDAY_LABEL: Record<Weekday, string> = { mon: 'Lun', tue: 'Mar', wed: 'Mié', thu: 'Jue', fri: 'Vie', sat: 'Sáb', sun: 'Dom' }
export const WEEKDAY_NAME: Record<Weekday, string> = { mon: 'Lunes', tue: 'Martes', wed: 'Miércoles', thu: 'Jueves', fri: 'Viernes', sat: 'Sábado', sun: 'Domingo' }

/** Semana fija: qué entrenamiento toca cada día (null = libre). */
export interface WeekPlan {
  id: 'week'
  days: Record<Weekday, string | null>
  updatedAt: number
}

/** Un día del calendario. `done` explícito gana a lo que se deduce del historial. */
export interface DayMark {
  /** YYYY-MM-DD */
  date: string
  done: boolean
  updatedAt: number
}

export interface WeightEntry {
  id: string
  date: number
  kg: number
  createdAt: number
}

export type BlockStatus = 'pending' | 'done' | 'skipped'

export interface BlockLog {
  blockId: string
  name: string
  type: BlockType
  role: BlockRole
  status: BlockStatus
  /** rounds / amrap: vueltas completadas. */
  roundsDone: number
  /** Tiempo que corrió el timer del bloque. */
  elapsedMs: number
  note?: string
  items: { itemId: string; exerciseId: string; name: string; dose: string; reps: number[] }[]
}

/** Una sesión hecha. Copia del entrenamiento tal como se hizo. */
export interface WorkoutLog {
  id: string
  workoutId: string
  workoutName: string
  icon: IconValue
  color: string
  /** YYYY-MM-DD del inicio. */
  date: string
  startedAt: number
  endedAt: number
  durationMs: number
  blocks: BlockLog[]
  snapshot: Workout
}

// ---------------------------------------------------------------------------

export const TYPE_INFO: Record<BlockType, { icon: string; name: string }> = {
  free: { icon: '⏱️', name: 'Libre' },
  timed: { icon: '⏳', name: 'Por tiempo' },
  emom: { icon: '🔁', name: 'EMOM' },
  amrap: { icon: '🔥', name: 'AMRAP' },
  rounds: { icon: '🔄', name: 'Vueltas' },
  intervals: { icon: '⚡', name: 'Intervalos' },
}

const fmtMin = (m: number) => `${Number.isInteger(m) ? m : m.toFixed(1).replace('.', ',')}'`
const fmtSec = (s: number) => (s >= 60 && s % 60 === 0 ? `${s / 60}'` : `${s} s`)

/** "EMOM 10'", "3 vueltas · desc. 60 s", "AMRAP 5'", "20 s / 40 s × 6". */
export function blockFormat(b: WorkoutBlock): string {
  switch (b.type) {
    case 'free':
      return b.estimatedMinutes ? `Libre · ~${fmtMin(b.estimatedMinutes)}` : 'Libre'
    case 'timed':
      return fmtMin(b.minutes ?? 0)
    case 'emom':
      return `EMOM ${fmtMin(b.minutes ?? 0)}`
    case 'amrap':
      return `AMRAP ${fmtMin(b.minutes ?? 0)}`
    case 'rounds':
      return `${b.rounds ?? 1} vuelta${(b.rounds ?? 1) === 1 ? '' : 's'}${b.restBetweenRounds ? ` · desc. ${fmtSec(b.restBetweenRounds)}` : ''}`
    case 'intervals':
      return `${fmtSec(b.work ?? 0)} / ${fmtSec(b.rest ?? 0)} × ${b.rounds ?? 1}`
  }
}

/** Minutos estimados del bloque, o null si no se puede saber. */
export function blockMinutes(b: WorkoutBlock): number | null {
  if (b.estimatedMinutes) return b.estimatedMinutes
  if (b.type === 'timed' || b.type === 'emom' || b.type === 'amrap') return b.minutes ?? null
  if (b.type === 'intervals') return (((b.work ?? 0) + (b.rest ?? 0)) * (b.rounds ?? 1)) / 60
  return null
}

export function workoutMinutes(w: Workout): { main: number; withOptional: number } {
  let main = 0
  let opt = 0
  for (const b of w.blocks) {
    const m = blockMinutes(b) ?? 0
    if (b.role === 'optional') opt += m
    else main += m
  }
  return { main: Math.round(main), withOptional: Math.round(main + opt) }
}

/** Orden en pantalla: principales, extras y cierre al final (respetando el orden dentro de cada grupo). */
export function orderedBlocks(w: Workout): WorkoutBlock[] {
  const rank: Record<BlockRole, number> = { main: 0, optional: 1, cooldown: 2 }
  return w.blocks
    .map((b, i) => ({ b, i }))
    .sort((x, y) => rank[x.b.role] - rank[y.b.role] || x.i - y.i)
    .map((x) => x.b)
}

/**
 * Botones rápidos para anotar reps. Los guardados en el ejercicio mandan; si no hay, se sacan de la dosis
 * ("8–12" → 8, 10, 12; "2–3" → 2, 3; "8 por pierna" → 8).
 */
export function repPresets(saved: number[] | undefined, dose: string): number[] {
  if (saved?.length) return saved
  const nums = (dose.match(/\d+/g) ?? []).map(Number).filter((n) => n > 0 && n < 200)
  if (/\d\s*s\b|seg|min|'/i.test(dose)) return [] // es un tiempo, no reps
  if (nums.length >= 2 && nums[1] > nums[0]) {
    const [a, b] = nums
    if (b - a <= 3) return Array.from({ length: b - a + 1 }, (_, i) => a + i)
    const mid = Math.round((a + b) / 2)
    return [a, mid, b]
  }
  if (nums.length) return [nums[0]]
  return []
}

/** YYYY-MM-DD en hora local. */
export function dayKey(ts: number): string {
  const d = new Date(ts)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function weekdayOf(ts: number): Weekday {
  return WEEKDAYS[(new Date(ts).getDay() + 6) % 7]
}

/** Resumen corto de lo que hiciste en un bloque, para "La última vez". */
export function blockLogSummary(l: BlockLog): string {
  if (l.status === 'skipped') return 'Saltado'
  const parts: string[] = []
  if ((l.type === 'rounds' || l.type === 'amrap') && l.roundsDone) parts.push(`${l.roundsDone} vuelta${l.roundsDone === 1 ? '' : 's'}`)
  for (const it of l.items) if (it.reps.length) parts.push(`${it.name}: ${it.reps.join('·')}`)
  if (!parts.length) parts.push('Hecho')
  return parts.join(' · ')
}
