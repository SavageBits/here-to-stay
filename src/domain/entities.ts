/**
 * Persisted entity interfaces — the data model from PRD §15.
 *
 * These describe the shape of records stored in IndexedDB (see data/db.ts).
 * IDs are UUID strings; timestamps are ISO-8601 strings. Kept in the domain
 * layer (not data/) so pure logic and repositories share one source of truth.
 */

import type { DateISO, Timestamp, WorkoutStatus, WorkoutType } from './types'

/**
 * A single daily body-weight measurement (PRD §5.1, §15).
 *
 * Constraint: at most one primary entry per calendar `date` — enforced by a
 * unique index in data/db.ts and upsert-by-date in weightRepo.
 */
export interface WeightEntry {
  id: string
  /** Calendar day of the weigh-in (`YYYY-MM-DD`, local). */
  date: DateISO
  /** Weight in pounds; supports decimals (PRD §5.1). */
  weight: number
  createdAt: Timestamp
  updatedAt: Timestamp
}

/** A workout template — Workout A or Workout B (PRD §6, §15). */
export interface WorkoutTemplate {
  id: string
  type: WorkoutType
  name: string
  createdAt: Timestamp
  updatedAt: Timestamp
}

/**
 * A logical exercise with a stable ID so progression and history attach to the
 * exercise, not a text string (PRD §10, §15). Renaming edits `name` here without
 * touching historical snapshots. `archivedAt` removes it from future templates
 * while preserving history (PRD §6, §16.4).
 */
export interface Exercise {
  id: string
  name: string
  createdAt: Timestamp
  updatedAt: Timestamp
  archivedAt: Timestamp | null
  /**
   * The exercise's target weight when it was last removed from a template. Lets
   * a re-added exercise resume at its prior target even if it has no completed
   * session history yet. `null`/absent for bodyweight or never-removed. Added in
   * schema v3.
   */
  lastTargetWeight?: number | null
}

/**
 * An exercise's placement within a template, carrying its current progression
 * target (PRD §10, §15). Progression state is kept per template exercise, not
 * shared across A and B (PRD §10 — MVP preference).
 */
export interface WorkoutTemplateExercise {
  id: string
  workoutTemplateId: string
  exerciseId: string
  sortOrder: number
  /** Current suggested target weight; `null` for bodyweight (PRD §8.2, §16.14). */
  targetWeight: number | null
  /**
   * Rest timer duration in seconds, auto-started after saving a set. `null`/absent
   * = no rest timer for this exercise. Added in schema v3 (optional field).
   */
  restSeconds?: number | null
  /** Per-exercise rep goal override; `null`/absent = use the Default reps setting. */
  repGoal?: number | null
  createdAt: Timestamp
  updatedAt: Timestamp
}

/** A single workout occurrence the user performs (PRD §11, §15). */
export interface WorkoutSession {
  id: string
  workoutType: WorkoutType
  startedAt: Timestamp
  /** Set when the user explicitly finishes the workout (PRD §11). */
  completedAt: Timestamp | null
  status: WorkoutStatus
  createdAt: Timestamp
  updatedAt: Timestamp
}

/**
 * Snapshot of one exercise within a session (PRD §15). Name and target are
 * copied in at session time so later renames/template edits never rewrite
 * history (PRD §10, §16.3–4). Progression results are recorded on completion
 * and recomputed deterministically on edit (PRD §11).
 */
export interface WorkoutExercise {
  id: string
  workoutSessionId: string
  exerciseId: string
  /** Exercise name as it was when the session ran (immutable history). */
  exerciseNameSnapshot: string
  sortOrder: number
  /** Target weight asked of the user this session; `null` for bodyweight. */
  targetWeightSnapshot: number | null
  /** Rest-timer seconds for this exercise this session; `null`/absent = none. */
  restSecondsSnapshot?: number | null
  /**
   * Rep goal in force this session (override or Default reps at start). Drives
   * the set pre-fill and progression; absent on older sessions (= 12 for
   * progression, the live Default reps for pre-fill).
   */
  repGoalSnapshot?: number | null
  /** Whether the user marked this exercise done (vs skipped/incomplete). */
  completed: boolean
  /**
   * Whether the exercise met the progression criteria this session
   * (PRD §9.2). `null` until the session is completed/evaluated.
   */
  progressionAchieved: boolean | null
  /**
   * Derived next target after evaluating this session (PRD §9.3). Computed
   * from the target + sets, never incrementally accumulated, so re-saving is
   * idempotent (PRD §11, §16.15).
   */
  nextTargetWeight: number | null
  createdAt: Timestamp
  updatedAt: Timestamp
}

/**
 * When an exercise is marked done in the focused logging view, whether to return
 * to the exercise list or auto-advance into the next exercise (user preference).
 */
export type AfterExerciseBehavior = 'list' | 'next'

/**
 * App-wide settings. A single row keyed by a fixed id (`'app'`). Extensible for
 * future preferences (units, goal weight, etc. — PRD §21).
 */
export interface AppSettings {
  id: 'app'
  afterExercise: AfterExerciseBehavior
  /** Reps pre-filled for each new set, for all exercises. Absent = 12. */
  defaultReps?: number
  /**
   * When the user last exported a JSON backup, so the app can nudge them to
   * back up their local-only data. `null`/absent = never backed up.
   */
  lastBackupAt?: Timestamp | null
  updatedAt: Timestamp
}

/** A single logged set within a workout exercise (PRD §8, §15). */
export interface ExerciseSet {
  id: string
  workoutExerciseId: string
  setNumber: number
  /** Actual weight used for this set; `null`/blank for bodyweight (PRD §8.2). */
  weight: number | null
  /** Reps completed; defaults to 12 in the UI (PRD §8.1). */
  reps: number
  createdAt: Timestamp
  updatedAt: Timestamp
}
