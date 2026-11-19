/**
 * App settings persistence — a single row keyed `'app'` (architecture §7). Reads
 * lazily create the row with defaults so callers always get a value.
 */

import type { HealthDB } from '../db'
import { db as defaultDb } from '../db'
import type { AfterExerciseBehavior, AppSettings } from '../../domain/entities'
import { nowTimestamp } from '../../lib/dates'

export const DEFAULT_SETTINGS: AppSettings = {
  id: 'app',
  afterExercise: 'list',
  defaultReps: 12,
  lastBackupAt: null,
  updatedAt: '',
}

/** Read settings, creating the default row on first access. */
export async function getSettings(db: HealthDB = defaultDb): Promise<AppSettings> {
  const existing = await db.settings.get('app')
  if (existing) return existing
  const created: AppSettings = { ...DEFAULT_SETTINGS, updatedAt: nowTimestamp() }
  await db.settings.put(created)
  return created
}

/** Update the "after exercise" behavior preference. */
export async function setAfterExercise(
  behavior: AfterExerciseBehavior,
  db: HealthDB = defaultDb,
): Promise<void> {
  await db.settings.put({
    ...(await getSettings(db)),
    afterExercise: behavior,
    updatedAt: nowTimestamp(),
  })
}

/** Update the default number of reps pre-filled for new sets. */
export async function setDefaultReps(reps: number, db: HealthDB = defaultDb): Promise<void> {
  await db.settings.put({
    ...(await getSettings(db)),
    defaultReps: Math.max(1, Math.round(reps)),
    updatedAt: nowTimestamp(),
  })
}

/** Record that the user just exported a JSON backup. */
export async function markBackedUp(
  db: HealthDB = defaultDb,
  at: string = nowTimestamp(),
): Promise<void> {
  await db.settings.put({
    ...(await getSettings(db)),
    lastBackupAt: at,
    updatedAt: nowTimestamp(),
  })
}
