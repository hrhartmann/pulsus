/** Evaluación semanal del calendario (semana de lunes a domingo). */
export interface WeekMark {
  symbol: string
  color: string
  label: string
}

/** 0 ⁇ rojo · 1 ? naranja · 2 ⁉ amarillo · 3 ✓ (mínimo) · 4 ! azul (objetivo) · 5+ ‼ celeste. */
export function weekMark(days: number): WeekMark {
  if (days <= 0) return { symbol: '⁇', color: '#ff4d5e', label: 'Sin deporte' }
  if (days === 1) return { symbol: '?', color: '#ff8a3d', label: '1 día' }
  if (days === 2) return { symbol: '⁉', color: '#ffc53d', label: '2 días' }
  if (days === 3) return { symbol: '✓', color: '#34d399', label: 'Mínimo cumplido' }
  if (days === 4) return { symbol: '!', color: '#4f7cff', label: 'Objetivo cumplido' }
  return { symbol: '‼', color: '#38bdf8', label: `${days} días` }
}

/** Lunes (00:00 local) de la semana de `ts`. */
export function mondayOf(ts: number): Date {
  const d = new Date(ts)
  d.setHours(0, 0, 0, 0)
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7))
  return d
}
