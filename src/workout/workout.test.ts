import { describe, expect, it } from 'vitest'
import * as C from './clock'
import { blockFormat, blockMinutes, orderedBlocks, repPresets, workoutMinutes, type Workout, type WorkoutBlock } from './model'

const blk = (over: Partial<WorkoutBlock>): WorkoutBlock => ({ id: 'b', name: 'B', role: 'main', type: 'free', items: [], ...over })
const items = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `i${i}`, exerciseId: `e${i}`, dose: '' }))

describe('reloj', () => {
  it('inicia, pausa y reanuda', () => {
    let c = C.start(C.newClock(), 1000)
    expect(C.elapsed(c, 6000)).toBe(5000)
    c = C.pause(c, 6000)
    expect(C.elapsed(c, 60_000)).toBe(5000)
    c = C.start(c, 60_000)
    expect(C.elapsed(c, 61_000)).toBe(6000)
  })
})

describe('vistas de timer', () => {
  it('free cuenta hacia arriba', () => {
    expect(C.view(blk({ type: 'free' }), 42_000)).toMatchObject({ dir: 'up', displayMs: 42_000, finished: false })
  })

  it('timed cuenta hacia abajo y termina', () => {
    const b = blk({ type: 'timed', minutes: 5 })
    expect(C.view(b, 60_000).displayMs).toBe(240_000)
    expect(C.view(b, 400_000)).toMatchObject({ displayMs: 0, finished: true })
  })

  it('EMOM: minuto actual y ejercicio alternado (impar/par y A-B-C)', () => {
    const two = blk({ type: 'emom', minutes: 10, items: items(2) })
    expect(C.view(two, 0)).toMatchObject({ phaseIndex: 1, itemIndex: 0, displayMs: 60_000 })
    expect(C.view(two, 61_000)).toMatchObject({ phaseIndex: 2, itemIndex: 1, displayMs: 59_000 })
    expect(C.view(two, 125_000)).toMatchObject({ phaseIndex: 3, itemIndex: 0 })
    const three = blk({ type: 'emom', minutes: 9, items: items(3) })
    expect(C.view(three, 3 * 60_000 + 1).itemIndex).toBe(0)
    expect(C.view(three, 2 * 60_000 + 1).itemIndex).toBe(2)
    expect(C.view(two, 600_000)).toMatchObject({ finished: true, phaseIndex: 10 })
  })

  it('intervalos alternan trabajo y descanso', () => {
    const b = blk({ type: 'intervals', work: 20, rest: 40, rounds: 6 })
    expect(C.view(b, 5_000)).toMatchObject({ phase: 'work', displayMs: 15_000, phaseIndex: 1 })
    expect(C.view(b, 25_000)).toMatchObject({ phase: 'rest', displayMs: 35_000, phaseIndex: 1 })
    expect(C.view(b, 61_000)).toMatchObject({ phase: 'work', phaseIndex: 2 })
    expect(C.view(b, 360_000)).toMatchObject({ finished: true })
  })
})

describe('eventos (bips)', () => {
  it('EMOM: 3-2-1 y bip en cada cambio de minuto', () => {
    const b = blk({ type: 'emom', minutes: 3, items: items(2) })
    const ev = C.events(b, 56_500, 60_500).map((e) => `${e.kind}@${e.at / 1000}`)
    expect(ev).toEqual(['tick@57', 'tick@58', 'tick@59', 'work@60'])
    expect(C.events(b, 179_000, 181_000).map((e) => e.kind)).toEqual(['end'])
  })

  it('intervalos: bip al pasar a descanso y a trabajo', () => {
    const b = blk({ type: 'intervals', work: 20, rest: 40, rounds: 2 })
    expect(C.events(b, 19_500, 20_500).map((e) => e.kind)).toEqual(['rest'])
    expect(C.events(b, 59_500, 60_500).map((e) => e.kind)).toEqual(['work'])
    expect(C.events(b, 119_500, 120_500).map((e) => e.kind)).toEqual(['end'])
  })

  it('free no suena; timed avisa al final', () => {
    expect(C.events(blk({ type: 'free' }), 0, 999_999)).toEqual([])
    expect(C.events(blk({ type: 'timed', minutes: 1 }), 56_000, 61_000).map((e) => e.kind)).toEqual(['tick', 'tick', 'tick', 'end'])
  })

  it('descanso entre vueltas', () => {
    expect(C.restEvents(60, 56_000, 61_000).map((e) => e.kind)).toEqual(['tick', 'tick', 'tick', 'end'])
  })
})

describe('modelo', () => {
  it('formato y minutos', () => {
    expect(blockFormat(blk({ type: 'emom', minutes: 10 }))).toBe("EMOM 10'")
    expect(blockFormat(blk({ type: 'rounds', rounds: 3, restBetweenRounds: 60 }))).toBe("3 vueltas · desc. 1'")
    expect(blockFormat(blk({ type: 'intervals', work: 20, rest: 40, rounds: 6 }))).toBe('20 s / 40 s × 6')
    expect(blockMinutes(blk({ type: 'intervals', work: 20, rest: 40, rounds: 6 }))).toBe(6)
    expect(blockMinutes(blk({ type: 'rounds', rounds: 3 }))).toBeNull()
  })

  it('totales con y sin opcionales; orden main → extra → cierre', () => {
    const w: Workout = {
      id: 'a',
      name: 'A',
      icon: { kind: 'emoji', value: 'A' },
      color: 'red',
      createdAt: 0,
      updatedAt: 0,
      blocks: [
        blk({ id: 'c', role: 'cooldown', type: 'timed', minutes: 5 }),
        blk({ id: 'm', role: 'main', type: 'emom', minutes: 10 }),
        blk({ id: 'o', role: 'optional', type: 'free', estimatedMinutes: 6 }),
      ],
    }
    expect(workoutMinutes(w)).toEqual({ main: 15, withOptional: 21 })
    expect(orderedBlocks(w).map((b) => b.id)).toEqual(['m', 'o', 'c'])
  })

  it('botones de reps a partir de la dosis', () => {
    expect(repPresets(undefined, '2–3')).toEqual([2, 3])
    expect(repPresets(undefined, '8–12')).toEqual([8, 10, 12])
    expect(repPresets(undefined, '8 por pierna')).toEqual([8])
    expect(repPresets(undefined, '20–30 s')).toEqual([])
    expect(repPresets(undefined, 'Máx')).toEqual([])
    expect(repPresets([4, 5, 6], '2–3')).toEqual([4, 5, 6])
  })
})

import planAbc from '../../public/plan-abc.pulsus.json'
import { planImport, validatePack, type Pack } from '../pack/pack'

describe('pulsus-pack/2', () => {
  it('el plan A·B·C de prueba es válido y se importa', () => {
    const v = validatePack(planAbc)
    expect(v).toEqual({ errors: [], warnings: [] })
    const plan = planImport(planAbc as Pack, [], [], 1000)
    expect(plan.workouts.map((w) => w.id)).toEqual(['a', 'b', 'c'])
    expect(plan.week?.days).toMatchObject({ mon: 'a', tue: 'b', wed: 'c', thu: 'a', fri: 'b', sat: null })
    const b = plan.workouts[1]
    expect(b.blocks.find((x) => x.name === 'Finisher')).toMatchObject({ type: 'intervals', work: 20, rest: 40, rounds: 6, role: 'main' })
    expect(new Set(b.blocks.map((x) => x.id)).size).toBe(b.blocks.length)
  })

  it('errores útiles: tipo sin datos obligatorios, rango en número, ejercicio inexistente, semana inválida', () => {
    const v = validatePack({
      format: 'pulsus-pack/2',
      exercises: [{ id: 'x', name: 'X' }],
      workouts: [
        {
          id: 'w',
          name: 'W',
          blocks: [
            { name: 'E', type: 'emom', items: [{ exercise: 'x' }] },
            { name: 'R', type: 'rounds', rounds: '3-4', items: [{ exercise: 'nope' }] },
          ],
        },
      ],
      week: { mon: 'w', tue: 'zzz', lunes: 'w' },
    })
    const all = v.errors.join('\n')
    expect(all).toMatch(/minutes: es obligatorio en bloques "emom"/)
    expect(all).toMatch(/rounds: no se aceptan rangos/)
    expect(all).toMatch(/no existe un ejercicio con id "nope"/)
    expect(all).toMatch(/week.tue/)
    expect(all).toMatch(/week.lunes/)
  })

  it('workouts en un paquete v1 es error', () => {
    expect(validatePack({ format: 'pulsus-pack/1', workouts: [] }).errors.join()).toMatch(/pulsus-pack\/2/)
  })

  it('reimportar actualiza sin duplicar y conserva createdAt', () => {
    const first = planImport(planAbc as Pack, [], [], 1000)
    const second = planImport(planAbc as Pack, first.exercises, [], 2000, first.workouts)
    expect(second.summary).toMatchObject({ workoutsCreated: 0, workoutsUpdated: 3, exercisesCreated: 0 })
    expect(second.workouts[0].createdAt).toBe(1000)
  })
})

import * as S from './session'
import { weekMark } from './weekly'

describe('sesión por bloques', () => {
  const w: Workout = {
    id: 'a',
    name: 'A',
    icon: { kind: 'emoji', value: 'A' },
    color: 'red',
    createdAt: 0,
    updatedAt: 0,
    blocks: [
      { id: 'cierre', name: 'Cierre', role: 'cooldown', type: 'timed', minutes: 5, items: [] },
      { id: 'ss', name: 'Superserie', role: 'main', type: 'rounds', rounds: 3, restBetweenRounds: 60, items: [{ id: 'flex', exerciseId: 'flex', dose: '8–12' }] },
    ],
  }

  it('ordena bloques y lleva vueltas con descanso que inicias tú', () => {
    let run = S.newRun(w, 'r1', 1000)
    expect(run.workout.blocks.map((b) => b.id)).toEqual(['ss', 'cierre'])
    run = S.mapBlock(run, 0, (b) => S.finishRound(b, 3, 60, 5000))
    expect(run.blocks[0]).toMatchObject({ roundsDone: 1 })
    expect(run.blocks[0].rest?.startedAt).toBe(5000)
    expect(run.blocks[0].clock.startedAt).toBe(5000)
    run = S.mapBlock(run, 0, (b) => S.finishRound(b, 3, 60, 90_000))
    run = S.mapBlock(run, 0, (b) => S.finishRound(b, 3, 60, 180_000))
    expect(run.blocks[0].rest).toBeNull() // sin descanso después de la última vuelta
  })

  it('anota reps y genera el registro; "la última vez" toma la sesión más reciente', () => {
    let run = S.newRun(w, 'r1', 1000)
    run = S.mapBlock(run, 0, (b) => S.addReps(S.addReps(b, 'flex', 10), 'flex', 9))
    run = S.mapBlock(run, 0, (b) => S.removeReps(b, 'flex', 1))
    run = S.mapBlock(run, 1, (b) => S.setStatus(b, 'skipped', 2000))
    const log = S.toLog(run, new Map([['flex', 'Flexión']]), 600_000)
    expect(log.blocks[0]).toMatchObject({ status: 'done', items: [{ name: 'Flexión', reps: [10] }] })
    expect(log.blocks[1].status).toBe('skipped')
    const older = { ...log, id: 'old', startedAt: 0, blocks: [{ ...log.blocks[0], items: [{ ...log.blocks[0].items[0], reps: [5] }] }] }
    expect(S.lastBlockLogs([older, log]).get('ss')?.items[0].reps).toEqual([10])
  })
})

describe('evaluación semanal', () => {
  it('símbolos', () => {
    expect([0, 1, 2, 3, 4, 5, 7].map((n) => weekMark(n).symbol)).toEqual(['⁇', '?', '⁉', '✓', '!', '‼', '‼'])
  })
})
