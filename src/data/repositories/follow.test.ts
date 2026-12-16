import { expect, it } from 'vitest'
import { makeTestDb } from '../testDb'
import { seedIfEmpty } from '../seed'
import { addSet, completeSession, setExerciseCompleted, startSession } from './sessionRepo'
import { getTemplateExerciseViews } from './templateRepo'

it('end to end: 60x12, 60x12, 60x5 from target 52.5 => next target 60', async () => {
  const db = await makeTestDb()
  await seedIfEmpty(db)
  const { session, exercises } = await startSession('A', db)
  const ex = exercises.find((e) => e.exerciseNameSnapshot === 'Dumbbell Incline Press')!
  await db.workoutExercises.update(ex.id, { targetWeightSnapshot: 52.5 })
  for (const reps of [12, 12, 5]) await addSet(ex.id, { weight: 60, reps }, db)
  await setExerciseCompleted(ex.id, true, db)
  await completeSession(session.id, db)

  const we = await db.workoutExercises.get(ex.id)
  console.log('RESULT', JSON.stringify(we), JSON.stringify((await getTemplateExerciseViews('A', db)).find((t) => t.exerciseId === ex.exerciseId)))
  expect(we?.nextTargetWeight).toBe(60)
  const next = await startSession('A', db)
  expect(next.exercises.find((e) => e.exerciseId === ex.exerciseId)?.targetWeightSnapshot).toBe(60)
})

it('an exercise with no sets is recorded as skipped even if marked done', async () => {
  const db = await makeTestDb()
  await seedIfEmpty(db)
  const { session, exercises } = await startSession('A', db)
  const [a, b] = exercises
  await setExerciseCompleted(a.id, true, db) // tapped Done with no sets
  void b // never touched
  await completeSession(session.id, db)
  for (const e of [a, b]) {
    const we = await db.workoutExercises.get(e.id)
    expect(we?.completed).toBe(false)
    expect(we?.nextTargetWeight).toBe(e.targetWeightSnapshot)
  }
})
