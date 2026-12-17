import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { Link, useLocation, useParams } from 'wouter'
import { BigTitle, Button, Confirm, EmptyState, IconBadge, Ico, IconButton, Sheet, Toggle, TopBar } from '../components/ui'
import { db } from '../db/db'
import { clock, dur, shortDate, time } from '../lib/format'
import type { IconValue } from '../types'
import { checkedDays, setDay } from '../workout/data'
import { dayKey } from '../workout/model'
import { mondayOf, weekMark } from '../workout/weekly'

export function HistoryScreen() {
  const [, navigate] = useLocation()
  const [month, setMonth] = useState(() => {
    const d = new Date()
    return new Date(d.getFullYear(), d.getMonth(), 1).getTime()
  })
  const [openDay, setOpenDay] = useState<string | null>(null)
  const checked = useLiveQuery(checkedDays, [])
  const legacy = useLiveQuery(() => db.sessions.orderBy('startedAt').reverse().toArray(), [])
  const logs = useLiveQuery(() => db.workoutLogs.orderBy('startedAt').reverse().toArray(), [])
  if (!checked || !legacy || !logs) return null

  // Sesiones de ambos tipos, más recientes primero.
  const entries = [
    ...logs.map((l) => ({
      id: l.id,
      href: `/registro/${l.id}`,
      name: l.workoutName,
      icon: l.icon,
      color: l.color,
      startedAt: l.startedAt,
      durationMs: l.durationMs,
      done: l.blocks.filter((b) => b.status === 'done').length,
      total: l.blocks.length,
      legacy: false,
    })),
    ...legacy.map((s) => ({
      id: s.id,
      href: `/historial/${s.id}`,
      name: s.routineName,
      icon: s.routineIcon,
      color: s.routineColor,
      startedAt: s.startedAt,
      durationMs: s.durationMs,
      done: s.completed ? 1 : 0,
      total: 1,
      legacy: true,
    })),
  ].sort((a, b) => b.startedAt - a.startedAt)

  // Evaluar semanas desde la primera con datos.
  const firstData = [...checked].sort()[0]
  const today = dayKey(Date.now())
  const weeks = calendarWeeks(month)
  const monthName = new Intl.DateTimeFormat('es', { month: 'long', year: 'numeric' }).format(month)
  const shift = (n: number) => {
    const d = new Date(month)
    setMonth(new Date(d.getFullYear(), d.getMonth() + n, 1).getTime())
  }
  const dayEntries = openDay ? entries.filter((e) => dayKey(e.startedAt) === openDay) : []

  return (
    <div>
      <BigTitle>Historial</BigTitle>
      <div className="mx-auto max-w-lg px-4 pt-2">
        <section className="rounded-3xl bg-surface p-3">
          <div className="mb-2 flex items-center justify-between px-1">
            <button type="button" aria-label="Mes anterior" onClick={() => shift(-1)} className="press grid h-9 w-9 place-items-center rounded-full bg-white/6">
              {Ico.back}
            </button>
            <div className="font-display text-xl font-bold tracking-wide uppercase">{monthName}</div>
            <button type="button" aria-label="Mes siguiente" onClick={() => shift(1)} className="press grid h-9 w-9 rotate-180 place-items-center rounded-full bg-white/6">
              {Ico.back}
            </button>
          </div>
          <div className="grid grid-cols-[repeat(7,1fr)_2.25rem] gap-1 text-center text-[11px] font-semibold text-faint">
            {['L', 'M', 'M', 'J', 'V', 'S', 'D'].map((d, i) => (
              <div key={i}>{d}</div>
            ))}
            <div>Sem</div>
          </div>
          <div className="mt-1 space-y-1">
            {weeks.map((w) => {
              const keys = w.map((d) => dayKey(d.getTime()))
              const count = keys.filter((k) => checked.has(k)).length
              const ended = keys[6] < today
              const evaluate = ended && firstData && keys[6] >= firstData
              const mark = weekMark(count)
              return (
                <div key={keys[0]} className="grid grid-cols-[repeat(7,1fr)_2.25rem] gap-1">
                  {w.map((d, i) => {
                    const k = keys[i]
                    const inMonth = d.getMonth() === new Date(month).getMonth()
                    const on = checked.has(k)
                    return (
                      <button
                        key={k}
                        type="button"
                        onClick={() => setOpenDay(k)}
                        className={`press relative grid aspect-square place-items-center rounded-xl text-sm font-semibold ${inMonth ? '' : 'opacity-30'} ${on ? 'bg-green-500/20 text-green-300' : 'bg-white/4'} ${k === today ? 'ring-2 ring-ink/60' : ''}`}
                      >
                        {on ? <span className="text-lg leading-none">✓</span> : d.getDate()}
                        {on && <span className="absolute top-0.5 right-1 text-[9px] text-green-300/70">{d.getDate()}</span>}
                      </button>
                    )
                  })}
                  <div className="grid place-items-center" title={evaluate ? mark.label : undefined}>
                    {evaluate ? (
                      <span className="font-display text-2xl leading-none font-bold" style={{ color: mark.color }}>
                        {mark.symbol}
                      </span>
                    ) : keys[0] <= today && keys[6] >= today ? (
                      <span className="text-[11px] font-semibold text-muted">{count}/4</span>
                    ) : null}
                  </div>
                </div>
              )
            })}
          </div>
          <div className="mt-3 flex flex-wrap justify-center gap-x-3 gap-y-1 px-1 text-[11px] text-muted">
            {[0, 1, 2, 3, 4, 5].map((n) => (
              <span key={n}>
                <b style={{ color: weekMark(n).color }}>{weekMark(n).symbol}</b> {n === 5 ? '5+' : n}
              </span>
            ))}
          </div>
        </section>
        <p className="mt-2 text-center text-xs text-faint">Toca un día para marcar que hiciste deporte. Al terminar una sesión en la app se marca solo.</p>

        <h2 className="mt-6 mb-2 font-display text-lg font-bold tracking-wide text-muted uppercase">Sesiones</h2>
        {entries.length === 0 && (
          <EmptyState emoji="📈" title="Sin sesiones">
            Cada entrenamiento que hagas queda guardado aquí, tal como lo hiciste.
          </EmptyState>
        )}
        <div className="space-y-2">
          {entries.slice(0, 60).map((e) => (
            <EntryRow key={e.id} e={e} />
          ))}
        </div>
      </div>

      <Sheet open={openDay !== null} onClose={() => setOpenDay(null)} title={openDay ? longDate(openDay) : ''}>
        {openDay && (
          <div className="space-y-3 pt-1 pb-2">
            <Toggle
              checked={checked.has(openDay)}
              onChange={(v) => void setDay(openDay, v)}
              label="Hice deporte este día"
              hint="Cuenta para la evaluación de la semana. No tiene que ser una rutina de la app."
            />
            {dayEntries.map((e) => (
              <button key={e.id} type="button" onClick={() => navigate(e.href)} className="block w-full text-left">
                <EntryRow e={e} asDiv />
              </button>
            ))}
          </div>
        )}
      </Sheet>
    </div>
  )
}

type Entry = { id: string; href: string; name: string; icon: IconValue; color: string; startedAt: number; durationMs: number; done: number; total: number; legacy: boolean }

function EntryRow({ e, asDiv }: { e: Entry; asDiv?: boolean }) {
  const inner = (
    <>
      <IconBadge icon={e.icon} colorKey={e.color} size={46} />
      <div className="min-w-0 flex-1">
        <div className="truncate font-semibold">{e.name}</div>
        <div className="text-sm text-muted">
          {shortDate(e.startedAt)} · {time(e.startedAt)}
          {e.legacy && ' · rutina anterior'}
        </div>
      </div>
      <div className="text-right">
        <div className="tabular font-display text-xl font-bold">{clock(e.durationMs / 1000)}</div>
        {!e.legacy && (
          <div className="text-xs text-muted">
            {e.done}/{e.total} bloques
          </div>
        )}
      </div>
    </>
  )
  if (asDiv) return <div className="flex items-center gap-3 rounded-2xl bg-surface-2 p-3">{inner}</div>
  return (
    <Link href={e.href} className="press flex items-center gap-3 rounded-2xl bg-surface p-3">
      {inner}
    </Link>
  )
}

/** Semanas (lunes a domingo) que cubren el mes. */
function calendarWeeks(monthStart: number): Date[][] {
  const first = mondayOf(monthStart)
  const m = new Date(monthStart).getMonth()
  const weeks: Date[][] = []
  const d = new Date(first)
  do {
    const w: Date[] = []
    for (let i = 0; i < 7; i++) {
      w.push(new Date(d))
      d.setDate(d.getDate() + 1)
    }
    weeks.push(w)
  } while (d.getMonth() === m)
  return weeks
}

function longDate(key: string): string {
  const [y, mo, da] = key.split('-').map(Number)
  const s = new Intl.DateTimeFormat('es', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(y, mo - 1, da))
  return s.charAt(0).toUpperCase() + s.slice(1)
}

function Stat({ value, label }: { value: string | number; label: string }) {
  return (
    <div className="rounded-2xl bg-surface p-3 text-center">
      <div className="tabular font-display text-3xl font-bold">{value}</div>
      <div className="text-[11px] text-muted">{label}</div>
    </div>
  )
}

export function SessionDetail() {
  const { id } = useParams<{ id: string }>()
  const [, navigate] = useLocation()
  const session = useLiveQuery(() => db.sessions.get(id), [id])
  const [confirm, setConfirm] = useState(false)
  if (!session) return null

  const ex = session.segments.filter((s) => s.kind === 'exercise')
  const done = ex.filter((s) => s.status === 'done').length

  return (
    <div className="min-h-dvh pb-16">
      <TopBar
        title="Detalle"
        left={
          <IconButton label="Volver" onClick={() => navigate('/historial')}>
            {Ico.back}
          </IconButton>
        }
      />
      <div className="mx-auto max-w-lg px-4 pt-5">
        <div className="flex items-center gap-4">
          <IconBadge icon={session.routineIcon} colorKey={session.routineColor} size={64} />
          <div>
            <div className="font-display text-3xl leading-tight font-bold tracking-wide uppercase">{session.routineName}</div>
            <div className="text-muted">
              {shortDate(session.startedAt)} · {time(session.startedAt)} – {time(session.endedAt)}
            </div>
          </div>
        </div>
        <div className="mt-4 grid grid-cols-3 gap-2">
          <Stat value={clock(session.durationMs / 1000)} label="duración" />
          <Stat value={`${done}/${ex.length}`} label="ejercicios" />
          <Stat value={session.completed ? '✓' : '—'} label={session.completed ? 'completa' : 'incompleta'} />
        </div>

        <h2 className="mt-6 mb-2 font-display text-lg font-bold tracking-wide text-muted uppercase">Así la hiciste</h2>
        <div className="divide-y divide-line/60 rounded-2xl bg-surface px-3">
          {session.segments.map((s, i) => (
            <div key={i}>
              {s.block && s.block !== session.segments[i - 1]?.block && <div className="pt-3 pb-1 text-xs font-bold tracking-wider text-muted uppercase">{s.block}</div>}
              <div className={`flex items-center gap-3 py-2.5 ${s.status !== 'done' ? 'opacity-50' : ''}`}>
                <span className="w-5 text-center text-sm">{s.status === 'done' ? '✓' : s.status === 'skipped' ? '↷' : '·'}</span>
                <span className="text-lg">{s.emoji ?? '💪'}</span>
                <div className="min-w-0 flex-1">
                  <div className={`truncate ${s.kind === 'exercise' ? 'font-semibold' : 'text-sm text-muted'}`}>
                    {s.name}
                    {s.side && <span className="font-normal text-muted"> · {s.side === 'left' ? 'izquierda' : 'derecha'}</span>}
                    {s.set && (
                      <span className="font-normal text-muted">
                        {' '}
                        · serie {s.set}/{s.sets}
                      </span>
                    )}
                  </div>
                  {s.note && <div className="text-xs text-muted">{s.note}</div>}
                </div>
                <div className="text-right text-sm">
                  {s.actualReps !== undefined ? (
                    <div className="tabular font-semibold text-accent">{s.actualReps} reps</div>
                  ) : (
                    <div className="tabular font-semibold">{clock(s.elapsedMs / 1000)}</div>
                  )}
                  <div className="text-xs text-faint">
                    {s.max
                      ? s.actualReps !== undefined
                        ? clock(s.elapsedMs / 1000)
                        : 'máx.'
                      : s.plannedReps
                        ? `${s.plannedReps} reps`
                        : s.plannedSeconds
                          ? `plan ${dur(s.plannedSeconds)}`
                          : ''}
                  </div>
                </div>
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
        title="¿Borrar este registro?"
        confirmLabel="Borrar"
        onConfirm={async () => {
          await db.sessions.delete(session.id)
          navigate('/historial', { replace: true })
        }}
        onCancel={() => setConfirm(false)}
      />
    </div>
  )
}
