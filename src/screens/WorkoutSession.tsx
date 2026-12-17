import { useLiveQuery } from 'dexie-react-hooks'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocation } from 'wouter'
import { audioReady, sounds, unlockAudio } from '../audio/audio'
import { BlobImage, Button, IconBadge, Ico, Sheet } from '../components/ui'
import { db } from '../db/db'
import { color } from '../lib/colors'
import { clock } from '../lib/format'
import { getSettings } from '../lib/settings'
import { useWakeLock } from '../lib/wakeLock'
import type { Exercise } from '../types'
import { clearActiveWorkout, loadActiveWorkout, saveActiveWorkout } from '../workout/active'
import * as C from '../workout/clock'
import { setDay } from '../workout/data'
import { TYPE_INFO, blockFormat, blockLogSummary, repPresets, type WorkoutBlock } from '../workout/model'
import * as S from '../workout/session'

/** Eventos más viejos que esto no suenan (pasaron con la app congelada). */
const FRESH_MS = 1500
const REST_COLOR = '#2dd4bf'

export function WorkoutSession() {
  const [, navigate] = useLocation()
  const [run, setRunState] = useState<S.WorkoutRun | null>(() => loadActiveWorkout())
  const runRef = useRef(run)
  const [now, setNow] = useState(() => Date.now())
  const [sheet, setSheet] = useState<{ block: number; itemId: string } | null>(null)
  const [exit, setExit] = useState(false)
  const [needsTap, setNeedsTap] = useState(() => !audioReady())
  const exercises = useLiveQuery(() => db.exercises.toArray(), [])
  const logs = useLiveQuery(() => (run ? db.workoutLogs.where('workoutId').equals(run.workout.id).toArray() : []), [run?.workout.id])
  const scroller = useRef<HTMLDivElement>(null)
  /** Último tiempo visto de cada bloque y de su descanso, para saber qué bips tocan. */
  const seen = useRef<Map<string, number>>(new Map())

  const setRun = useCallback((fn: (r: S.WorkoutRun) => S.WorkoutRun) => {
    const cur = runRef.current
    if (!cur) return
    const next = fn(cur)
    runRef.current = next
    setRunState(next)
    saveActiveWorkout(next)
  }, [])

  useWakeLock(!!run)

  useEffect(() => {
    if (!run) navigate('/', { replace: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // ---------- Reloj y bips ----------
  useEffect(() => {
    const tick = () => {
      const t = Date.now()
      setNow(t)
      const r = runRef.current
      if (!r) return
      const s = getSettings()
      const play = (kind: C.ClockEventKind) => {
        if (kind === 'tick') {
          if (s.countdown) sounds.tick()
        } else if (kind === 'work') sounds.exerciseStart()
        else if (kind === 'rest') sounds.restStart()
        else sounds.finish()
      }
      r.blocks.forEach((b, i) => {
        const block = r.workout.blocks[i]
        if (C.running(b.clock)) {
          const key = `c${i}`
          const e = C.elapsed(b.clock, t)
          const prev = seen.current.get(key) ?? e
          for (const ev of C.events(block, prev, e)) if (e - ev.at <= FRESH_MS) play(ev.kind)
          seen.current.set(key, e)
        }
        if (b.rest && block.restBetweenRounds) {
          const key = `r${i}`
          const e = C.elapsed(b.rest, t)
          const prev = seen.current.get(key) ?? e
          for (const ev of C.restEvents(block.restBetweenRounds, prev, e)) if (e - ev.at <= FRESH_MS) play(ev.kind === 'end' ? 'work' : ev.kind)
          seen.current.set(key, e)
          if (e >= block.restBetweenRounds * 1000) {
            seen.current.delete(key)
            setRun((cur) => S.mapBlock(cur, i, (x) => ({ ...x, rest: null })))
          }
        }
      })
    }
    const id = setInterval(tick, 250)
    document.addEventListener('visibilitychange', tick)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [setRun])

  // ---------- Swipe ↔ índice ----------
  const goTo = useCallback(
    (i: number, smooth = true) => {
      const el = scroller.current
      if (el) el.scrollTo({ left: i * el.clientWidth, behavior: smooth ? 'smooth' : 'auto' })
      setRun((r) => ({ ...r, index: i }))
    },
    [setRun],
  )
  useEffect(() => {
    if (run) goTo(run.index, false)
    // solo al montar
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const onScroll = () => {
    const el = scroller.current
    const r = runRef.current
    if (!el || !r) return
    const i = Math.round(el.scrollLeft / el.clientWidth)
    if (i !== r.index && i >= 0 && i <= r.workout.blocks.length) setRun((x) => ({ ...x, index: i }))
  }

  if (!run || !exercises) return <div className="min-h-dvh bg-bg" />
  const exMap = new Map(exercises.map((e) => [e.id, e]))
  const last = S.lastBlockLogs(logs ?? [])
  const accent = color(run.workout.color).solid
  const count = run.workout.blocks.length

  const save = async () => {
    const r = runRef.current!
    const t = Date.now()
    const log = S.toLog(r, new Map(exercises.map((e) => [e.id, e.name])), t)
    await db.workoutLogs.put(log)
    if (log.blocks.some((b) => b.status === 'done')) await setDay(log.date, true)
    clearActiveWorkout()
    sounds.finish()
    navigate(`/registro/${log.id}`, { replace: true })
  }

  const sheetBlock = sheet ? run.workout.blocks[sheet.block] : null
  const sheetItem = sheetBlock?.items.find((it) => it.id === sheet!.itemId)

  return (
    <div className="pt-safe pb-safe fixed inset-0 flex flex-col bg-bg">
      {/* Barra superior */}
      <div className="flex items-center gap-2 px-3">
        <button type="button" aria-label="Terminar" onClick={() => setExit(true)} className="press grid h-11 w-11 place-items-center rounded-full bg-white/8">
          {Ico.close}
        </button>
        <div className="min-w-0 flex-1 text-center">
          <div className="truncate text-sm font-semibold text-muted">{run.workout.name}</div>
          <div className="tabular font-display text-2xl leading-none font-bold tracking-wider">
            <span className="text-faint">TOTAL </span>
            {clock((now - run.startedAt) / 1000)}
          </div>
        </div>
        <button type="button" aria-label="Resumen" onClick={() => goTo(count)} className="press grid h-11 w-11 place-items-center rounded-full bg-white/8">
          {Ico.list}
        </button>
      </div>

      {/* Progreso por bloques: toca para saltar */}
      <div className="mt-3 flex gap-1 px-4">
        {run.workout.blocks.map((b, i) => {
          const st = run.blocks[i].status
          const cur = i === run.index
          const bg = st === 'done' ? '#34d399' : st === 'skipped' ? '#ffffff30' : cur ? accent : '#ffffff18'
          return (
            <button key={b.id} type="button" aria-label={`Ir a ${b.name}`} onClick={() => goTo(i)} className="flex flex-1 flex-col items-stretch gap-1 py-1">
              <span className="block rounded-full transition-all" style={{ height: cur ? 8 : 5, background: bg, opacity: b.role === 'optional' && !cur ? 0.6 : 1 }} />
            </button>
          )
        })}
      </div>

      {/* Tarjetas: swipe horizontal */}
      <div
        ref={scroller}
        onScroll={onScroll}
        className="flex min-h-0 flex-1 snap-x snap-mandatory overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {run.workout.blocks.map((b, i) => (
          <div key={b.id} className="h-full w-full shrink-0 snap-center overflow-y-auto px-4 pt-3 pb-6">
            <BlockPanel
              block={b}
              state={run.blocks[i]}
              now={now}
              accent={accent}
              position={`${i + 1}/${count}`}
              exMap={exMap}
              lastSummary={last.get(b.id) ? blockLogSummary(last.get(b.id)!) : undefined}
              onItem={(itemId) => setSheet({ block: i, itemId })}
              update={(fn) => setRun((r) => S.mapBlock(r, i, fn))}
              onDone={(status) => {
                setRun((r) => S.mapBlock(r, i, (x) => S.setStatus(x, status, Date.now())))
                if (i < count) goTo(i + 1)
              }}
            />
          </div>
        ))}
        <div className="h-full w-full shrink-0 snap-center overflow-y-auto px-4 pt-3 pb-6">
          <Summary run={run} onGo={goTo} onSave={() => void save()} />
        </div>
      </div>

      {/* Ejercicio: reps y ficha. No pausa el timer. */}
      {sheet && sheetBlock && sheetItem && (
        <ItemSheet
          exercise={exMap.get(sheetItem.exerciseId)}
          dose={sheetItem.dose}
          note={sheetItem.note}
          reps={run.blocks[sheet.block].reps[sheetItem.id] ?? []}
          lastReps={last.get(sheetBlock.id)?.items.find((x) => x.itemId === sheetItem.id)?.reps}
          onAdd={(n) => setRun((r) => S.mapBlock(r, sheet.block, (x) => S.addReps(x, sheetItem.id, n)))}
          onRemove={(k) => setRun((r) => S.mapBlock(r, sheet.block, (x) => S.removeReps(x, sheetItem.id, k)))}
          onClose={() => setSheet(null)}
        />
      )}

      <Sheet open={exit} onClose={() => setExit(false)}>
        <div className="pt-4 text-center">
          <h2 className="font-display text-2xl font-bold tracking-wide uppercase">¿Terminar la sesión?</h2>
          <p className="mt-2 text-muted">Llevas {clock((now - run.startedAt) / 1000)}.</p>
          <div className="mt-6 flex flex-col gap-2">
            <Button onClick={() => void save()}>Guardar en historial</Button>
            <Button
              variant="danger"
              onClick={() => {
                clearActiveWorkout()
                navigate('/', { replace: true })
              }}
            >
              Salir sin guardar
            </Button>
            <Button variant="ghost" onClick={() => setExit(false)}>
              Seguir entrenando
            </Button>
          </div>
        </div>
      </Sheet>

      {needsTap && (
        <button
          type="button"
          onClick={() => {
            unlockAudio()
            setNeedsTap(false)
          }}
          className="animate-fade fixed inset-0 z-50 flex flex-col items-center justify-center gap-3 bg-bg/90 backdrop-blur"
        >
          <div className="text-5xl">🔊</div>
          <div className="font-display text-3xl font-bold tracking-wide uppercase">Toca para continuar</div>
          <div className="text-muted">Activa el sonido de los timers</div>
        </button>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------

function BlockPanel({
  block,
  state,
  now,
  accent,
  position,
  exMap,
  lastSummary,
  onItem,
  update,
  onDone,
}: {
  block: WorkoutBlock
  state: S.BlockRun
  now: number
  accent: string
  position: string
  exMap: Map<string, Exercise>
  lastSummary?: string
  onItem: (itemId: string) => void
  update: (fn: (b: S.BlockRun) => S.BlockRun) => void
  onDone: (status: 'done' | 'skipped') => void
}) {
  const e = C.elapsed(state.clock, now)
  const v = C.view(block, e)
  const isRunning = C.running(state.clock)
  const restLeft = state.rest && block.restBetweenRounds ? Math.max(0, block.restBetweenRounds * 1000 - C.elapsed(state.rest, now)) : null
  const rounds = block.rounds ?? 1
  const roundsComplete = block.type === 'rounds' && state.roundsDone >= rounds
  const phaseColor = restLeft !== null || v.phase === 'rest' ? REST_COLOR : accent
  const display = restLeft !== null ? restLeft : v.displayMs
  const urgent = (restLeft !== null || v.dir === 'down') && isRunning && display <= 3000 && display > 0
  const shown = v.dir === 'up' && restLeft === null ? clock(Math.floor(display / 1000)) : clock(Math.ceil(display / 1000))

  let caption = ''
  if (restLeft !== null) caption = `Descanso · luego vuelta ${state.roundsDone + 1}/${rounds}`
  else if (block.type === 'emom') caption = v.finished ? 'EMOM terminado' : `Minuto ${v.phaseIndex}/${v.phaseCount}`
  else if (block.type === 'intervals') caption = v.finished ? 'Intervalos terminados' : `${v.phase === 'work' ? 'Trabajo' : 'Descanso'} ${v.phaseIndex}/${v.phaseCount}`
  else if (block.type === 'rounds') caption = roundsComplete ? `${rounds} vueltas hechas` : `Vuelta ${state.roundsDone + 1}/${rounds}`
  else if (block.type === 'amrap') caption = v.finished ? 'Tiempo' : `${state.roundsDone} vuelta${state.roundsDone === 1 ? '' : 's'}`
  else if (block.type === 'timed') caption = v.finished ? 'Tiempo' : 'Cuenta regresiva'
  else caption = 'Cronómetro'

  return (
    <div className="flex min-h-full flex-col gap-3">
      {/* Encabezado */}
      <div>
        <div className="flex items-center gap-2 text-xs font-bold tracking-wider text-muted uppercase">
          <span>{position}</span>
          {block.role !== 'main' && <span className="rounded-full border border-white/15 px-2 py-0.5">{block.role === 'optional' ? 'Extra' : 'Cierre'}</span>}
          {state.status === 'done' && <span className="rounded-full bg-green-500/15 px-2 py-0.5 text-green-400">Hecho</span>}
          {state.status === 'skipped' && <span className="rounded-full bg-white/10 px-2 py-0.5">Saltado</span>}
        </div>
        <div className="mt-1 flex items-center gap-2">
          <h1 className="min-w-0 flex-1 font-display text-[2.1rem] leading-none font-bold tracking-wide uppercase">{block.name}</h1>
          <span className="shrink-0 rounded-full px-3 py-1 text-sm font-bold" style={{ background: `${accent}26`, color: accent }}>
            {TYPE_INFO[block.type].icon} {blockFormat(block)}
          </span>
        </div>
        {block.note && <p className="mt-1.5 text-sm text-muted">{block.note}</p>}
      </div>

      {/* Timer */}
      <div className="rounded-3xl bg-surface p-4" style={{ boxShadow: isRunning || restLeft !== null ? `inset 0 0 0 2px ${phaseColor}55` : undefined }}>
        <div className="text-center text-xs font-bold tracking-[0.2em] uppercase" style={{ color: phaseColor }}>
          {caption}
        </div>
        <div
          className={`tabular text-center font-display text-[5.5rem] leading-none font-bold transition-transform ${urgent ? 'scale-105' : ''}`}
          style={{ color: urgent ? phaseColor : undefined }}
        >
          {shown}
        </div>
        {v.progress !== null && restLeft === null && (
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10">
            <div className="h-full rounded-full transition-[width] duration-200 ease-linear" style={{ width: `${v.progress * 100}%`, background: phaseColor }} />
          </div>
        )}
        {restLeft !== null && block.restBetweenRounds && (
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10">
            <div
              className="h-full rounded-full transition-[width] duration-200 ease-linear"
              style={{ width: `${(1 - restLeft / (block.restBetweenRounds * 1000)) * 100}%`, background: REST_COLOR }}
            />
          </div>
        )}

        <div className="mt-3 flex items-center justify-center gap-3">
          <button
            type="button"
            aria-label="Reiniciar"
            onClick={() => update((b) => S.resetClock(b))}
            disabled={!C.started(state.clock)}
            className="press grid h-12 w-12 place-items-center rounded-full bg-white/8 text-xl disabled:opacity-30"
          >
            ↺
          </button>
          {restLeft !== null ? (
            <button
              type="button"
              onClick={() => update((b) => ({ ...b, rest: null }))}
              className="press h-14 flex-1 rounded-full font-semibold text-bg"
              style={{ background: REST_COLOR }}
            >
              Saltar descanso
            </button>
          ) : (
            <button
              type="button"
              aria-label={isRunning ? 'Pausa' : 'Iniciar'}
              onClick={() => {
                if (!C.started(state.clock)) sounds.exerciseStart()
                update((b) => S.toggleClock(b, Date.now()))
              }}
              className="press flex h-14 flex-1 items-center justify-center gap-2 rounded-full font-semibold text-bg"
              style={{ background: accent }}
            >
              {isRunning ? Ico.pause : Ico.play} {isRunning ? 'Pausa' : C.started(state.clock) ? 'Seguir' : 'Iniciar'}
            </button>
          )}
        </div>

        {block.type === 'rounds' && restLeft === null && !roundsComplete && (
          <button
            type="button"
            onClick={() => {
              sounds.restStart()
              update((b) => S.finishRound(b, rounds, block.restBetweenRounds, Date.now()))
            }}
            className="press mt-2 h-14 w-full rounded-2xl border-2 font-semibold"
            style={{ borderColor: accent, color: accent }}
          >
            ✓ Terminé la vuelta {state.roundsDone + 1}
            {block.restBetweenRounds && state.roundsDone + 1 < rounds ? ` → descanso ${block.restBetweenRounds} s` : ''}
          </button>
        )}
        {block.type === 'rounds' && state.roundsDone > 0 && restLeft === null && (
          <button type="button" onClick={() => update((b) => ({ ...b, roundsDone: Math.max(0, b.roundsDone - 1) }))} className="mt-1 w-full py-1 text-xs text-faint">
            Deshacer vuelta
          </button>
        )}
        {block.type === 'amrap' && (
          <div className="mt-2 flex gap-2">
            <button
              type="button"
              aria-label="Restar vuelta"
              onClick={() => update((b) => ({ ...b, roundsDone: Math.max(0, b.roundsDone - 1) }))}
              className="press h-16 w-16 rounded-2xl bg-white/8 text-2xl font-bold"
            >
              −
            </button>
            <button
              type="button"
              onClick={() => update((b) => ({ ...b, roundsDone: b.roundsDone + 1 }))}
              className="press h-16 flex-1 rounded-2xl font-display text-2xl font-bold tracking-wide text-bg uppercase"
              style={{ background: accent }}
            >
              +1 vuelta
            </button>
          </div>
        )}
      </div>

      {/* Ejercicios */}
      <div className="space-y-2">
        {block.items.map((it, k) => {
          const ex = exMap.get(it.exerciseId)
          const now_ = block.type === 'emom' && C.started(state.clock) && !v.finished && v.itemIndex === k
          const reps = state.reps[it.id] ?? []
          return (
            <button
              key={it.id}
              type="button"
              onClick={() => onItem(it.id)}
              className="press flex w-full items-center gap-3 rounded-2xl bg-surface p-3 text-left"
              style={now_ ? { boxShadow: `inset 0 0 0 2px ${accent}`, background: `${accent}18` } : undefined}
            >
              {ex ? <IconBadge icon={ex.icon} colorKey={ex.color} size={44} /> : <div className="h-11 w-11" />}
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline gap-2">
                  <span className="truncate font-semibold">{ex?.name ?? it.exerciseId}</span>
                  {now_ && (
                    <span className="shrink-0 text-[11px] font-bold tracking-wider uppercase" style={{ color: accent }}>
                      Ahora
                    </span>
                  )}
                </div>
                <div className="truncate text-sm text-muted">
                  {block.type === 'emom' && block.items.length > 1 && (
                    <span>
                      Min {k + 1}
                      {block.items.length === 2 ? (k === 0 ? ' (impar)' : ' (par)') : ''} ·{' '}
                    </span>
                  )}
                  {it.dose}
                  {it.note && ` · ${it.note}`}
                </div>
                {reps.length > 0 && (
                  <div className="tabular mt-0.5 text-sm font-semibold" style={{ color: accent }}>
                    ✓ {reps.join(' · ')}
                  </div>
                )}
              </div>
              <span className="shrink-0 rounded-full bg-white/8 px-3 py-1.5 text-xs font-semibold text-muted">Anotar</span>
            </button>
          )
        })}
      </div>

      {lastSummary && <div className="rounded-2xl bg-white/4 px-3 py-2 text-sm text-muted">🕘 La última vez: {lastSummary}</div>}

      <div className="mt-auto grid grid-cols-[1fr_2fr] gap-2 pt-2">
        <Button variant="secondary" onClick={() => onDone('skipped')}>
          Saltar
        </Button>
        <Button onClick={() => onDone('done')}>✓ Bloque hecho</Button>
      </div>
    </div>
  )
}

function Summary({ run, onGo, onSave }: { run: S.WorkoutRun; onGo: (i: number) => void; onSave: () => void }) {
  const done = run.blocks.filter((b) => b.status === 'done').length
  return (
    <div className="flex min-h-full flex-col gap-3">
      <h1 className="font-display text-[2.1rem] leading-none font-bold tracking-wide uppercase">Resumen</h1>
      <p className="text-muted">
        {done} de {run.blocks.length} bloques hechos.
      </p>
      <div className="divide-y divide-line/60 rounded-2xl bg-surface">
        {run.workout.blocks.map((b, i) => {
          const st = run.blocks[i].status
          return (
            <button key={b.id} type="button" onClick={() => onGo(i)} className="flex w-full items-center gap-3 px-4 py-3 text-left">
              <span className="w-5 text-center">{st === 'done' ? '✅' : st === 'skipped' ? '↷' : '·'}</span>
              <span className={`flex-1 font-semibold ${st === 'pending' ? 'text-muted' : ''}`}>{b.name}</span>
              <span className="text-xs text-faint">{blockFormat(b)}</span>
            </button>
          )
        })}
      </div>
      <div className="mt-auto pt-2">
        <Button className="w-full text-lg" onClick={onSave}>
          Guardar y terminar
        </Button>
      </div>
    </div>
  )
}

function ItemSheet({
  exercise,
  dose,
  note,
  reps,
  lastReps,
  onAdd,
  onRemove,
  onClose,
}: {
  exercise?: Exercise
  dose: string
  note?: string
  reps: number[]
  lastReps?: number[]
  onAdd: (n: number) => void
  onRemove: (i: number) => void
  onClose: () => void
}) {
  const presets = repPresets(exercise?.repPresets, dose)
  const [custom, setCustom] = useState(presets[presets.length - 1] ?? reps[reps.length - 1] ?? 10)
  const [editing, setEditing] = useState(false)
  const [presetText, setPresetText] = useState(presets.join(', '))

  const savePresets = async () => {
    const list = [...new Set((presetText.match(/\d+/g) ?? []).map(Number).filter((n) => n > 0 && n <= 500))].slice(0, 6)
    if (exercise) await db.exercises.update(exercise.id, { repPresets: list.length ? list : undefined, updatedAt: Date.now() })
    setEditing(false)
  }

  return (
    <Sheet open onClose={onClose} title={exercise?.name ?? 'Ejercicio'}>
      <div className="space-y-5 pt-1 pb-2">
        <div className="flex items-baseline gap-3">
          <div className="font-display text-4xl leading-none font-bold">{dose || '—'}</div>
          {note && <div className="text-sm text-muted">{note}</div>}
        </div>

        <section>
          <div className="mb-2 flex items-center justify-between">
            <div className="text-xs font-bold tracking-wider text-muted uppercase">Anotado</div>
            {lastReps && lastReps.length > 0 && <div className="text-xs text-faint">Última vez: {lastReps.join(' · ')}</div>}
          </div>
          {reps.length ? (
            <div className="flex flex-wrap gap-2">
              {reps.map((n, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => onRemove(i)}
                  className="press tabular flex items-center gap-1.5 rounded-full bg-accent/15 py-1.5 pr-2.5 pl-3.5 font-display text-xl font-bold text-accent"
                  aria-label={`Quitar ${n}`}
                >
                  {n} <span className="text-sm opacity-60">×</span>
                </button>
              ))}
            </div>
          ) : (
            <div className="text-sm text-faint">Toca un número cada vez que termines una serie, vuelta o minuto.</div>
          )}
        </section>

        <section>
          {presets.length > 0 && (
            <div className="grid grid-cols-3 gap-2">
              {presets.map((n) => (
                <button key={n} type="button" onClick={() => onAdd(n)} className="press tabular h-16 rounded-2xl bg-surface-2 font-display text-3xl font-bold">
                  {n}
                </button>
              ))}
            </div>
          )}
          <div className="mt-2 flex items-center gap-2">
            <button type="button" onClick={() => setCustom((c) => Math.max(0, c - 1))} className="press h-14 w-14 rounded-2xl bg-surface-2 text-2xl font-bold">
              −
            </button>
            <input
              inputMode="numeric"
              aria-label="Repeticiones"
              className="tabular h-14 w-20 rounded-2xl bg-surface-2 text-center font-display text-3xl font-bold outline-none focus:ring-2 focus:ring-accent/60"
              value={custom}
              onChange={(e) => setCustom(Number(e.target.value.replace(/\D/g, '')) || 0)}
            />
            <button type="button" onClick={() => setCustom((c) => c + 1)} className="press h-14 w-14 rounded-2xl bg-surface-2 text-2xl font-bold">
              +
            </button>
            <Button className="h-14 flex-1" onClick={() => onAdd(custom)}>
              Anotar
            </Button>
          </div>
          {exercise &&
            (editing ? (
              <div className="mt-3 flex gap-2">
                <input
                  className="h-11 min-w-0 flex-1 rounded-xl bg-surface-2 px-3"
                  value={presetText}
                  onChange={(e) => setPresetText(e.target.value)}
                  placeholder="Ej: 8, 10, 12"
                />
                <Button className="h-11" onClick={() => void savePresets()}>
                  Guardar
                </Button>
              </div>
            ) : (
              <button type="button" onClick={() => setEditing(true)} className="mt-2 text-sm text-muted underline">
                Editar botones rápidos
              </button>
            ))}
        </section>

        {exercise && (exercise.description || exercise.tips || exercise.easier || exercise.harder || exercise.techniqueImageId) && (
          <section className="space-y-3 border-t border-line/60 pt-4">
            {exercise.techniqueImageId && <BlobImage id={exercise.techniqueImageId} className="max-h-64 w-full rounded-2xl object-contain" />}
            {exercise.description && <p className="leading-snug">{exercise.description}</p>}
            {exercise.tips && (
              <div>
                <div className="mb-1 text-xs font-bold tracking-wider text-muted uppercase">Tips</div>
                <p className="leading-snug text-ink/90">{exercise.tips}</p>
              </div>
            )}
            {(exercise.easier || exercise.harder) && (
              <div className="grid grid-cols-2 gap-2 text-sm">
                {exercise.easier && (
                  <div className="rounded-2xl bg-surface-2 p-3">
                    <div className="mb-1 text-xs font-bold text-green-400 uppercase">Más fácil</div>
                    {exercise.easier}
                  </div>
                )}
                {exercise.harder && (
                  <div className="rounded-2xl bg-surface-2 p-3">
                    <div className="mb-1 text-xs font-bold text-red-400 uppercase">Más difícil</div>
                    {exercise.harder}
                  </div>
                )}
              </div>
            )}
          </section>
        )}
      </div>
    </Sheet>
  )
}
