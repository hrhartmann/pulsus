/**
 * Extensión `pulsus-pack/2`: entrenamientos por bloques y semana fija.
 * Puro (sin base de datos) para poder testearlo. Lo usa src/pack/pack.ts.
 */
import { COLOR_KEYS } from '../lib/colors'
import { WEEKDAYS, type BlockRole, type BlockType, type WeekPlan, type Weekday, type Workout, type WorkoutBlock } from './model'

export interface PackItem {
  exercise: string
  dose?: string
  note?: string
}
export interface PackWorkoutBlock {
  id?: string
  name: string
  role?: BlockRole
  type: BlockType
  minutes?: number
  rounds?: number
  restBetweenRounds?: number
  work?: number
  rest?: number
  estimatedMinutes?: number
  note?: string
  items: PackItem[]
}
export interface PackWorkout {
  id: string
  name: string
  description?: string
  emoji?: string
  color?: string
  blocks: PackWorkoutBlock[]
}
export type PackWeek = Partial<Record<Weekday, string | null>>

const TYPES: BlockType[] = ['free', 'timed', 'emom', 'amrap', 'rounds', 'intervals']
const ROLES: BlockRole[] = ['main', 'optional', 'cooldown']
const ID_RE = /^[a-z0-9][a-z0-9-]{0,63}$/
const KEYS = {
  workout: ['id', 'name', 'description', 'emoji', 'color', 'blocks'],
  block: ['id', 'name', 'role', 'type', 'minutes', 'rounds', 'restBetweenRounds', 'work', 'rest', 'estimatedMinutes', 'note', 'items'],
  item: ['exercise', 'dose', 'note'],
}
const REQUIRED: Record<BlockType, (keyof PackWorkoutBlock)[]> = {
  free: [],
  timed: ['minutes'],
  emom: ['minutes'],
  amrap: ['minutes'],
  rounds: ['rounds'],
  intervals: ['work', 'rest', 'rounds'],
}
const rangeMsg = 'no se aceptan rangos en números. Usa un número fijo y pon el rango en "note" (o en "dose" de los ítems)'

type Err = (path: string, msg: string) => void
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

export function slug(s: string): string {
  return (
    s
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40) || 'bloque'
  )
}

export function validateWorkouts(workouts: unknown, week: unknown, exIds: Set<string>, err: Err, warn: Err): void {
  const wIds = new Set<string>()
  if (workouts !== undefined && !Array.isArray(workouts)) return err('workouts', 'debe ser una lista')
  ;((workouts as unknown[]) ?? []).forEach((w, i) => {
    const p = `workouts[${i}]`
    if (!isObj(w)) return err(p, 'debe ser un objeto')
    const label = typeof w.name === 'string' ? `${p} "${w.name}"` : p
    for (const k of Object.keys(w)) if (!KEYS.workout.includes(k)) warn(label, `campo desconocido "${k}" (se ignora)`)
    if (typeof w.id !== 'string' || !ID_RE.test(w.id)) err(`${label}.id`, 'debe ser un id en minúsculas, números y guiones')
    else if (wIds.has(w.id)) err(`${label}.id`, `"${w.id}" está repetido`)
    else wIds.add(w.id)
    if (typeof w.name !== 'string' || !w.name.trim()) err(`${label}.name`, 'es obligatorio')
    if (w.color !== undefined && !COLOR_KEYS.includes(w.color as string)) err(`${label}.color`, `debe ser uno de: ${COLOR_KEYS.join(', ')}`)
    if (!Array.isArray(w.blocks) || !w.blocks.length) return err(`${label}.blocks`, 'debe ser una lista con al menos un bloque')
    const bIds = new Set<string>()
    w.blocks.forEach((b, bi) => {
      const bp = `${label}.blocks[${bi}]`
      if (!isObj(b)) return err(bp, 'debe ser un objeto')
      const bl = typeof b.name === 'string' ? `${bp} "${b.name}"` : bp
      for (const k of Object.keys(b)) if (!KEYS.block.includes(k)) warn(bl, `campo desconocido "${k}" (se ignora)`)
      if (typeof b.name !== 'string' || !b.name.trim()) err(`${bl}.name`, 'es obligatorio')
      if (!TYPES.includes(b.type as BlockType)) return err(`${bl}.type`, `debe ser uno de: ${TYPES.join(', ')}`)
      if (b.role !== undefined && !ROLES.includes(b.role as BlockRole)) err(`${bl}.role`, `debe ser uno de: ${ROLES.join(', ')}`)
      const id = b.id !== undefined ? b.id : typeof b.name === 'string' ? slug(b.name) : ''
      if (b.id !== undefined && (typeof b.id !== 'string' || !ID_RE.test(b.id))) err(`${bl}.id`, 'debe ser un id en minúsculas, números y guiones')
      else if (bIds.has(id as string)) err(`${bl}.id`, `dos bloques tienen el id "${id}". Ponle "id" distinto a uno de ellos (se usa para mostrar "La última vez")`)
      bIds.add(id as string)
      for (const k of REQUIRED[b.type as BlockType]) if (b[k] === undefined) err(`${bl}.${k}`, `es obligatorio en bloques "${b.type}"`)
      for (const [k, min, max, int] of [
        ['minutes', 0.5, 240, false],
        ['estimatedMinutes', 0.5, 240, false],
        ['rounds', 1, 50, true],
        ['restBetweenRounds', 0, 900, true],
        ['work', 1, 3600, true],
        ['rest', 0, 3600, true],
      ] as const) {
        const v = b[k]
        if (v === undefined) continue
        if (typeof v === 'string') err(`${bl}.${k}`, rangeMsg)
        else if (typeof v !== 'number' || (int && !Number.isInteger(v)) || v < min || v > max) err(`${bl}.${k}`, `debe ser un número${int ? ' entero' : ''} entre ${min} y ${max}`)
      }
      if (b.note !== undefined && typeof b.note !== 'string') err(`${bl}.note`, 'debe ser texto')
      if (!Array.isArray(b.items)) return err(`${bl}.items`, 'debe ser una lista')
      if (!b.items.length && b.type !== 'free' && b.type !== 'timed') warn(`${bl}.items`, 'el bloque no tiene ejercicios')
      b.items.forEach((it, ii) => {
        const ip = `${bl}.items[${ii}]`
        if (!isObj(it)) return err(ip, 'debe ser un objeto')
        for (const k of Object.keys(it)) if (!KEYS.item.includes(k)) warn(ip, `campo desconocido "${k}" (se ignora)`)
        if (typeof it.exercise !== 'string') err(`${ip}.exercise`, 'debe ser el id de un ejercicio')
        else if (!exIds.has(it.exercise)) err(`${ip}.exercise`, `no existe un ejercicio con id "${it.exercise}" en "exercises"`)
        if (it.dose !== undefined && typeof it.dose !== 'string') err(`${ip}.dose`, 'debe ser texto (ej: "8–12", "30 s por lado")')
        if (it.note !== undefined && typeof it.note !== 'string') err(`${ip}.note`, 'debe ser texto')
      })
    })
  })

  if (week === undefined) return
  if (!isObj(week)) return err('week', 'debe ser un objeto { "mon": "id", … }')
  for (const [k, v] of Object.entries(week)) {
    if (!WEEKDAYS.includes(k as Weekday)) err(`week.${k}`, `día desconocido. Usa: ${WEEKDAYS.join(', ')}`)
    else if (v !== null && (typeof v !== 'string' || !wIds.has(v))) err(`week.${k}`, `no existe un entrenamiento con id "${String(v)}" en "workouts"`)
  }
}

/** Convierte los entrenamientos del paquete al modelo de la app. `idMap`: ids de ejercicios del paquete → de la app. */
export function planWorkouts(
  workouts: PackWorkout[] = [],
  idMap: Map<string, string>,
  existing: Workout[],
  colorFor: (id: string) => string,
  now: number,
): { workouts: Workout[]; created: number; updated: number } {
  const byId = new Map(existing.map((w) => [w.id, w]))
  let created = 0
  let updated = 0
  const out = workouts.map((pw): Workout => {
    const prev = byId.get(pw.id)
    if (prev) updated++
    else created++
    return {
      id: pw.id,
      name: pw.name.trim(),
      description: pw.description,
      icon: prev?.icon.kind === 'image' ? prev.icon : { kind: 'emoji', value: pw.emoji?.trim() || '🏋️' },
      color: pw.color ?? prev?.color ?? colorFor(pw.id),
      blocks: pw.blocks.map((b): WorkoutBlock => {
        const blockId = b.id ?? slug(b.name)
        const seen = new Map<string, number>()
        return {
          id: blockId,
          name: b.name.trim(),
          role: b.role ?? 'main',
          type: b.type,
          minutes: b.minutes,
          rounds: b.rounds,
          restBetweenRounds: b.restBetweenRounds,
          work: b.work,
          rest: b.rest,
          estimatedMinutes: b.estimatedMinutes,
          note: b.note,
          items: b.items.map((it) => {
            const n = (seen.get(it.exercise) ?? 0) + 1
            seen.set(it.exercise, n)
            return { id: n === 1 ? it.exercise : `${it.exercise}-${n}`, exerciseId: idMap.get(it.exercise) ?? it.exercise, dose: it.dose ?? '', note: it.note }
          }),
        }
      }),
      createdAt: prev?.createdAt ?? now,
      updatedAt: now,
    }
  })
  return { workouts: out, created, updated }
}

export function planWeek(week: PackWeek | undefined, now: number): WeekPlan | null {
  if (!week) return null
  const days = Object.fromEntries(WEEKDAYS.map((d) => [d, week[d] ?? null])) as WeekPlan['days']
  return { id: 'week', days, updatedAt: now }
}
