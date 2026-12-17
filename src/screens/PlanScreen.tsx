import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { Link, useLocation } from 'wouter'
import { unlockAudio } from '../audio/audio'
import { BigTitle, Button, IconBadge, Ico, Sheet } from '../components/ui'
import { db } from '../db/db'
import { color } from '../lib/colors'
import { loadActiveWorkout } from '../workout/active'
import { checkedDays } from '../workout/data'
import { WEEKDAYS, WEEKDAY_LABEL, WEEKDAY_NAME, dayKey, weekdayOf, workoutMinutes, type WeekPlan, type Weekday, type Workout } from '../workout/model'
import { mondayOf } from '../workout/weekly'

const EMPTY_WEEK: WeekPlan = { id: 'week', days: { mon: null, tue: null, wed: null, thu: null, fri: null, sat: null, sun: null }, updatedAt: 0 }

export function PlanScreen() {
  const [, navigate] = useLocation()
  const workouts = useLiveQuery(() => db.workouts.orderBy('createdAt').toArray(), [])
  const week = useLiveQuery(async () => (await db.plan.get('week')) ?? EMPTY_WEEK, [])
  const checked = useLiveQuery(checkedDays, [])
  const [editing, setEditing] = useState<Weekday | null>(null)
  const [active] = useState(() => loadActiveWorkout())

  if (!workouts || !week) return null
  const byId = new Map(workouts.map((w) => [w.id, w]))
  const now = Date.now()
  const today = weekdayOf(now)
  const monday = mondayOf(now)
  const dateOf = (i: number) => {
    const d = new Date(monday)
    d.setDate(d.getDate() + i)
    return d
  }
  const todayWorkout = week.days[today] ? byId.get(week.days[today]!) : undefined
  const doneThisWeek = WEEKDAYS.filter((_, i) => checked?.has(dayKey(dateOf(i).getTime()))).length

  const setDayWorkout = async (day: Weekday, id: string | null) => {
    await db.plan.put({ id: 'week', days: { ...week.days, [day]: id }, updatedAt: Date.now() })
    setEditing(null)
  }

  return (
    <div>
      <BigTitle
        right={
          <Link href="/ajustes" aria-label="Ajustes" className="press mb-1 grid h-10 w-10 place-items-center rounded-full bg-surface-2 text-lg">
            ⚙️
          </Link>
        }
      >
        Plan
      </BigTitle>

      <div className="mx-auto max-w-lg space-y-4 px-4 pt-2">
        {active && (
          <button type="button" onClick={() => navigate('/sesion')} className="press flex w-full items-center gap-3 rounded-3xl border border-accent/50 bg-accent/10 p-4 text-left">
            <span className="relative flex h-3 w-3">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-accent opacity-75" />
              <span className="relative inline-flex h-3 w-3 rounded-full bg-accent" />
            </span>
            <div className="flex-1">
              <div className="text-xs font-semibold tracking-wider text-accent uppercase">En curso</div>
              <div className="font-semibold">{active.workout.name}</div>
            </div>
            <span className="text-sm font-semibold text-accent">Continuar →</span>
          </button>
        )}

        {/* Tira de la semana */}
        <div className="grid grid-cols-7 gap-1.5">
          {WEEKDAYS.map((d, i) => {
            const w = week.days[d] ? byId.get(week.days[d]!) : undefined
            const isToday = d === today
            const done = checked?.has(dayKey(dateOf(i).getTime()))
            return (
              <button
                key={d}
                type="button"
                onClick={() => (w ? navigate(`/entreno/${w.id}`) : setEditing(d))}
                className={`press flex flex-col items-center gap-1 rounded-2xl py-2 ${isToday ? 'bg-ink text-bg' : 'bg-surface'}`}
              >
                <span className={`text-[11px] font-semibold ${isToday ? '' : 'text-muted'}`}>{WEEKDAY_LABEL[d]}</span>
                <span className="text-lg leading-none">{w ? (w.icon.kind === 'emoji' ? w.icon.value : '🏋️') : '·'}</span>
                <span className={`h-1.5 w-1.5 rounded-full ${done ? 'bg-green-400' : 'bg-transparent'}`} />
              </button>
            )
          })}
        </div>
        <div className="-mt-2 text-right text-xs text-muted">{doneThisWeek} de 4 días con deporte esta semana</div>

        {/* Hoy */}
        <section
          className="overflow-hidden rounded-3xl border border-line bg-surface"
          style={todayWorkout ? { backgroundImage: `radial-gradient(120% 90% at 100% 0%, ${color(todayWorkout.color).solid}26, transparent 60%)` } : undefined}
        >
          <div className="p-5">
            <div className="text-xs font-semibold tracking-wider text-muted uppercase">Hoy · {WEEKDAY_NAME[today]}</div>
            {todayWorkout ? (
              <>
                <Link href={`/entreno/${todayWorkout.id}`} className="mt-2 flex items-center gap-3">
                  <IconBadge icon={todayWorkout.icon} colorKey={todayWorkout.color} size={56} />
                  <div className="min-w-0">
                    <div className="font-display text-3xl leading-tight font-bold tracking-wide uppercase">{todayWorkout.name}</div>
                    <div className="text-sm text-muted">{summary(todayWorkout)}</div>
                  </div>
                </Link>
                <div className="mt-4 grid grid-cols-2 gap-2">
                  <Button variant="secondary" onClick={() => navigate(`/entreno/${todayWorkout.id}`)}>
                    Ver bloques
                  </Button>
                  <Button
                    onClick={() => {
                      unlockAudio()
                      navigate(`/entreno/${todayWorkout.id}/empezar`)
                    }}
                  >
                    {Ico.play} Empezar
                  </Button>
                </div>
              </>
            ) : (
              <div className="mt-2">
                <div className="font-display text-3xl font-bold tracking-wide uppercase">Libre</div>
                <div className="text-sm text-muted">Descanso, o el deporte que quieras. Márcalo en Historial si hiciste algo.</div>
              </div>
            )}
          </div>
        </section>

        {/* Semana editable */}
        <section>
          <h2 className="mb-2 font-display text-lg font-bold tracking-wide text-muted uppercase">Semana</h2>
          <div className="divide-y divide-line/60 rounded-3xl bg-surface">
            {WEEKDAYS.map((d) => {
              const w = week.days[d] ? byId.get(week.days[d]!) : undefined
              return (
                <div key={d} className={`flex items-center gap-3 px-4 py-3 ${d === today ? 'bg-white/4' : ''}`}>
                  <div className={`w-11 text-sm font-bold ${d === today ? 'text-accent' : 'text-muted'}`}>{WEEKDAY_LABEL[d]}</div>
                  {w ? (
                    <Link href={`/entreno/${w.id}`} className="flex min-w-0 flex-1 items-center gap-3">
                      <IconBadge icon={w.icon} colorKey={w.color} size={34} />
                      <div className="min-w-0">
                        <div className="truncate font-semibold">{w.name}</div>
                        <div className="truncate text-xs text-muted">{summary(w)}</div>
                      </div>
                    </Link>
                  ) : (
                    <div className="flex-1 text-faint">Libre</div>
                  )}
                  <button
                    type="button"
                    onClick={() => setEditing(d)}
                    aria-label={`Cambiar ${WEEKDAY_NAME[d]}`}
                    className="press grid h-9 w-9 place-items-center rounded-full text-muted"
                  >
                    {Ico.edit}
                  </button>
                </div>
              )
            })}
          </div>
        </section>

        {workouts.length === 0 && (
          <div className="rounded-3xl border border-dashed border-line p-5 text-center">
            <div className="text-3xl">📦</div>
            <div className="mt-2 font-semibold">Todavía no hay entrenamientos</div>
            <p className="mt-1 text-sm text-muted">Importa un paquete de entrenamientos (Ajustes → Importar paquete) o carga el plan de prueba.</p>
            <Button className="mx-auto mt-3" onClick={() => navigate('/importar/@plan-abc')}>
              Cargar plan A · B · C
            </Button>
          </div>
        )}
      </div>

      <Sheet open={editing !== null} onClose={() => setEditing(null)} title={editing ? WEEKDAY_NAME[editing] : ''}>
        <div className="space-y-2 pt-1">
          {workouts.map((w) => (
            <button
              key={w.id}
              type="button"
              onClick={() => void setDayWorkout(editing!, w.id)}
              className={`press flex w-full items-center gap-3 rounded-2xl p-3 text-left ${editing && week.days[editing] === w.id ? 'bg-white/10 ring-2 ring-ink/30' : 'bg-surface-2'}`}
            >
              <IconBadge icon={w.icon} colorKey={w.color} size={40} />
              <div className="min-w-0 flex-1">
                <div className="truncate font-semibold">{w.name}</div>
                <div className="truncate text-xs text-muted">{summary(w)}</div>
              </div>
            </button>
          ))}
          <button type="button" onClick={() => void setDayWorkout(editing!, null)} className="press w-full rounded-2xl bg-surface-2 p-3 text-left font-semibold text-muted">
            Libre (sin entrenamiento)
          </button>
        </div>
      </Sheet>
    </div>
  )
}

function summary(w: Workout): string {
  const m = workoutMinutes(w)
  const time = m.withOptional > m.main ? `~${m.main}' (+${m.withOptional - m.main}' extra)` : `~${m.main}'`
  return `${w.blocks.length} bloques · ${time}`
}
