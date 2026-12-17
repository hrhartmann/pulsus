import type { WorkoutRun } from './session'

/** Sesión por bloques en curso. Se guarda en cada cambio para continuar si iOS recarga la app. */
const KEY = 'pulsus.activeWorkout'

export function loadActiveWorkout(): WorkoutRun | null {
  try {
    const raw = localStorage.getItem(KEY)
    return raw ? (JSON.parse(raw) as WorkoutRun) : null
  } catch {
    return null
  }
}
export function saveActiveWorkout(run: WorkoutRun): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(run))
  } catch {
    // sin almacenamiento local
  }
}
export function clearActiveWorkout(): void {
  try {
    localStorage.removeItem(KEY)
  } catch {
    // nada
  }
}
