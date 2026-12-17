/** Lecturas de la base de datos que usan varias pantallas de Pulsus 1.0. */
import { db } from '../db/db'
import { dayKey } from './model'

/** Días con deporte: lo marcado a mano gana; si no, cuenta cualquier sesión registrada ese día. */
export async function checkedDays(): Promise<Set<string>> {
  const [marks, logs, legacy] = await Promise.all([db.days.toArray(), db.workoutLogs.toArray(), db.sessions.toArray()])
  const out = new Set<string>()
  for (const l of logs) out.add(l.date)
  for (const s of legacy) out.add(dayKey(s.startedAt))
  for (const m of marks) {
    if (m.done) out.add(m.date)
    else out.delete(m.date)
  }
  return out
}

export async function setDay(date: string, done: boolean): Promise<void> {
  await db.days.put({ date, done, updatedAt: Date.now() })
}
