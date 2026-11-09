/**
 * Grouping for the weigh-in history list (PRD §5.1).
 *
 * The current week stays day-by-day because that is the part being actively
 * worked on; everything older collapses into calendar weeks summarised by their
 * average, so a long history stays scannable. Weeks run Monday–Sunday, so a
 * given week keeps the same label and contents as time passes.
 */

import type { WeightEntry } from './entities'
import type { DateISO } from './types'
import { addDays, startOfWeekISO } from '../lib/dates'
import { WINDOW_DAYS } from './weightStats'

/** A single weigh-in shown on its own row. */
export interface HistoryDay {
  kind: 'day'
  entry: WeightEntry
}

/** A collapsed calendar week, summarised by the average of the days it contains. */
export interface HistoryWeek {
  kind: 'week'
  /** The week's Monday — the "Week of" date, even if it has no weigh-in. */
  start: DateISO
  /** The week's Sunday, `start + 6`. */
  end: DateISO
  /** Mean of the weigh-ins present in the week; weeks with none are omitted. */
  average: number
  /** The week's weigh-ins, newest first, for the expanded view. */
  entries: WeightEntry[]
}

export type HistoryGroup = HistoryDay | HistoryWeek

/**
 * Split weigh-ins into loose recent days followed by collapsed weeks, newest
 * first.
 *
 * Days in the Monday-anchored week containing `anchor` are returned
 * individually. Older entries are bucketed by the Monday of their own calendar
 * week; weeks with no weigh-ins are skipped rather than rendered empty.
 */
export function groupWeightHistory(entries: WeightEntry[], anchor: DateISO): HistoryGroup[] {
  if (entries.length === 0) return []

  const newestFirst = [...entries].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))

  // Anything in this week stays a loose day. Entries dated after the anchor (a
  // weigh-in logged for a future date) are loose too, so they never vanish
  // into a collapsed week.
  const currentWeekStart = startOfWeekISO(anchor)
  const loose = newestFirst.filter((e) => e.date >= currentWeekStart)
  const older = newestFirst.filter((e) => e.date < currentWeekStart)

  const groups: HistoryGroup[] = loose.map((entry) => ({ kind: 'day', entry }))

  // Bucket by the Monday of each entry's own week, so a week's label and
  // contents stay fixed regardless of when the history is viewed.
  const buckets = new Map<DateISO, WeightEntry[]>()
  for (const entry of older) {
    const start = startOfWeekISO(entry.date)
    const bucket = buckets.get(start)
    if (bucket) bucket.push(entry)
    else buckets.set(start, [entry])
  }

  const starts = [...buckets.keys()].sort((a, b) => (a < b ? 1 : a > b ? -1 : 0))
  for (const start of starts) {
    const weekEntries = buckets.get(start)!
    const sum = weekEntries.reduce((acc, e) => acc + e.weight, 0)
    groups.push({
      kind: 'week',
      start,
      end: addDays(start, WINDOW_DAYS - 1),
      average: sum / weekEntries.length,
      entries: weekEntries,
    })
  }

  return groups
}
