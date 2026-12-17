/**
 * Timers de bloque. Funciones puras: todo se calcula con la hora real (`now`), igual que el reproductor v0,
 * para que si iOS congela la página el timer siga correcto al volver.
 */
import type { WorkoutBlock } from './model'

export interface Clock {
  startedAt: number | null
  pausedAt: number | null
  pausedMs: number
}

export const newClock = (): Clock => ({ startedAt: null, pausedAt: null, pausedMs: 0 })

export function elapsed(c: Clock, now: number): number {
  if (c.startedAt === null) return 0
  return Math.max(0, (c.pausedAt ?? now) - c.startedAt - c.pausedMs)
}
export const running = (c: Clock) => c.startedAt !== null && c.pausedAt === null
export const started = (c: Clock) => c.startedAt !== null

export function start(c: Clock, now: number): Clock {
  if (c.startedAt === null) return { startedAt: now, pausedAt: null, pausedMs: 0 }
  if (c.pausedAt !== null) return { ...c, pausedMs: c.pausedMs + (now - c.pausedAt), pausedAt: null }
  return c
}
export function pause(c: Clock, now: number): Clock {
  return running(c) ? { ...c, pausedAt: now } : c
}

/** Duración total del timer del bloque (ms), o null si es ascendente sin fin (free, rounds). */
export function totalMs(b: WorkoutBlock): number | null {
  if (b.type === 'timed' || b.type === 'emom' || b.type === 'amrap') return (b.minutes ?? 0) * 60_000
  if (b.type === 'intervals') return ((b.work ?? 0) + (b.rest ?? 0)) * 1000 * (b.rounds ?? 1)
  return null
}

export interface ClockView {
  /** Lo que muestra el número grande (ms). */
  displayMs: number
  /** 'down' = cuenta regresiva; 'up' = cronómetro. */
  dir: 'up' | 'down'
  /** 0–1 para la barra o el anillo. */
  progress: number | null
  finished: boolean
  /** EMOM: minuto actual (1…N). Intervalos: intervalo actual (1…N). */
  phaseIndex?: number
  phaseCount?: number
  /** Intervalos: trabajo o descanso. */
  phase?: 'work' | 'rest'
  /** EMOM: índice del ítem que toca este minuto. */
  itemIndex?: number
}

export function view(b: WorkoutBlock, e: number): ClockView {
  const total = totalMs(b)
  if (total === null) return { displayMs: e, dir: 'up', progress: null, finished: false }
  const finished = total > 0 && e >= total
  const ee = Math.min(e, total)
  if (b.type === 'emom') {
    const minutes = b.minutes ?? 0
    const m = Math.min(Math.floor(ee / 60_000), Math.max(0, minutes - 1))
    const n = Math.max(1, b.items.length)
    return {
      displayMs: finished ? 0 : 60_000 - (ee - m * 60_000),
      dir: 'down',
      progress: total ? ee / total : 0,
      finished,
      phaseIndex: m + 1,
      phaseCount: minutes,
      itemIndex: m % n,
    }
  }
  if (b.type === 'intervals') {
    const work = (b.work ?? 0) * 1000
    const cycle = work + (b.rest ?? 0) * 1000
    const k = cycle ? Math.min(Math.floor(ee / cycle), (b.rounds ?? 1) - 1) : 0
    const within = ee - k * cycle
    const isWork = within < work
    return {
      displayMs: finished ? 0 : isWork ? work - within : cycle - within,
      dir: 'down',
      progress: total ? ee / total : 0,
      finished,
      phaseIndex: k + 1,
      phaseCount: b.rounds ?? 1,
      phase: finished ? 'rest' : isWork ? 'work' : 'rest',
    }
  }
  return { displayMs: total - ee, dir: 'down', progress: total ? ee / total : 0, finished }
}

export type ClockEventKind = 'tick' | 'work' | 'rest' | 'end'
export interface ClockEvent {
  kind: ClockEventKind
  /** Tiempo del bloque (ms) en que ocurre. */
  at: number
}

/** Momentos (en tiempo del bloque) en que suena algo. */
function boundaries(b: WorkoutBlock): { at: number; kind: Exclude<ClockEventKind, 'tick'> }[] {
  const total = totalMs(b)
  if (total === null || total <= 0) return []
  const out: { at: number; kind: Exclude<ClockEventKind, 'tick'> }[] = []
  if (b.type === 'emom') {
    for (let m = 1; m < (b.minutes ?? 0); m++) out.push({ at: m * 60_000, kind: 'work' })
  } else if (b.type === 'intervals') {
    const work = (b.work ?? 0) * 1000
    const cycle = work + (b.rest ?? 0) * 1000
    for (let k = 0; k < (b.rounds ?? 1); k++) {
      if (b.rest) out.push({ at: k * cycle + work, kind: 'rest' })
      if (k > 0) out.push({ at: k * cycle, kind: 'work' })
    }
  }
  out.push({ at: total, kind: 'end' })
  return out.sort((x, y) => x.at - y.at)
}

/**
 * Eventos que ocurrieron entre dos lecturas del timer del bloque (`from` exclusivo, `to` inclusivo):
 * cambio de minuto/fase, fin, y 3-2-1 antes de cada uno.
 */
export function events(b: WorkoutBlock, from: number, to: number): ClockEvent[] {
  if (to <= from) return []
  const out: ClockEvent[] = []
  let prev = 0
  for (const x of boundaries(b)) {
    for (const s of [3, 2, 1]) {
      const at = x.at - s * 1000
      if (at > prev && at > from && at <= to) out.push({ kind: 'tick', at })
    }
    if (x.at > from && x.at <= to) out.push({ kind: x.kind, at: x.at })
    prev = x.at
  }
  return out.sort((x, y) => x.at - y.at)
}

/** Descanso entre vueltas (bloques `rounds`): cuenta regresiva que inicias tú. */
export function restEvents(restSeconds: number, from: number, to: number): ClockEvent[] {
  const total = restSeconds * 1000
  const out: ClockEvent[] = []
  for (const s of [3, 2, 1]) {
    const at = total - s * 1000
    if (at > 0 && at > from && at <= to) out.push({ kind: 'tick', at })
  }
  if (total > from && total <= to) out.push({ kind: 'end', at: total })
  return out
}
