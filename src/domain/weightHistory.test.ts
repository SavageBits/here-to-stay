import { describe, expect, it } from 'vitest'
import type { WeightEntry } from './entities'
import { groupWeightHistory } from './weightHistory'

/**
 * Tests for history grouping (PRD §5.1): the current Monday–Sunday week stays
 * as individual rows, older weigh-ins collapse into calendar weeks.
 *
 * Anchor dates below are chosen deliberately: 2026-11-11 is a Wednesday, so its
 * week runs 2026-11-09 (Mon) – 2026-11-15 (Sun).
 */

let seq = 0
const entry = (date: string, weight: number): WeightEntry => {
  seq += 1
  const ts = `2020-01-01T00:00:${String(seq).padStart(2, '0')}.000Z`
  return { id: `e${seq}`, date, weight, createdAt: ts, updatedAt: ts }
}

describe('groupWeightHistory', () => {
  it('returns nothing for an empty history', () => {
    expect(groupWeightHistory([], '2026-11-11')).toEqual([])
  })

  it('keeps the current week as individual rows, newest first', () => {
    const entries = [
      entry('2026-11-09', 159.4),
      entry('2026-11-10', 159.2),
      entry('2026-11-11', 159.2),
    ]
    const groups = groupWeightHistory(entries, '2026-11-11')

    expect(groups.map((g) => g.kind)).toEqual(['day', 'day', 'day'])
    expect(groups.map((g) => (g.kind === 'day' ? g.entry.date : null))).toEqual([
      '2026-11-11',
      '2026-11-10',
      '2026-11-09',
    ])
  })

  it('collapses days before the current Monday into a calendar week', () => {
    const entries = [
      // Prior week: Mon 2026-11-02 .. Sun 2026-11-08.
      entry('2026-11-02', 160.0),
      entry('2026-11-03', 160.2),
      entry('2026-11-08', 160.1),
      // Current week: Mon 2026-11-09 onwards.
      entry('2026-11-11', 159.2),
    ]
    const groups = groupWeightHistory(entries, '2026-11-11')

    // 11-08 is the Sunday of the prior week, so it collapses rather than
    // staying loose — the week boundary is the Monday, not a rolling 7 days.
    expect(groups.map((g) => g.kind)).toEqual(['day', 'week'])

    const week = groups[1]
    if (week.kind !== 'week') throw new Error('expected a week group')
    expect(week.start).toBe('2026-11-02')
    expect(week.end).toBe('2026-11-08')
    expect(week.average).toBeCloseTo((160.0 + 160.2 + 160.1) / 3, 5)
    expect(week.entries.map((e) => e.date)).toEqual(['2026-11-08', '2026-11-03', '2026-11-02'])
  })

  it('snaps week boundaries to Monday regardless of which days have weigh-ins', () => {
    const entries = [
      entry('2026-11-04', 161.0), // Wed, week of 11-02
      entry('2026-10-28', 162.0), // Wed, week of 10-26
      entry('2026-10-22', 163.0), // Thu, week of 10-19
      entry('2026-10-15', 164.0), // Thu, week of 10-12
    ]
    const groups = groupWeightHistory(entries, '2026-11-11')

    expect(groups.map((g) => (g.kind === 'week' ? [g.start, g.end] : g.entry.date))).toEqual([
      ['2026-11-02', '2026-11-08'],
      ['2026-10-26', '2026-11-01'],
      ['2026-10-19', '2026-10-25'],
      ['2026-10-12', '2026-10-18'],
    ])
  })

  it('groups a Monday-to-Sunday span into a single week', () => {
    const entries = [
      entry('2026-11-02', 160.0), // Mon
      entry('2026-11-08', 161.0), // Sun
    ]
    const groups = groupWeightHistory(entries, '2026-11-11')

    expect(groups).toHaveLength(1)
    const week = groups[0]
    if (week.kind !== 'week') throw new Error('expected a week group')
    expect(week.start).toBe('2026-11-02')
    expect(week.end).toBe('2026-11-08')
  })

  it('skips weeks that contain no weigh-ins', () => {
    const entries = [entry('2026-11-04', 161.0), entry('2026-08-01', 170.0)]
    const groups = groupWeightHistory(entries, '2026-11-11')

    expect(groups).toHaveLength(2)
    expect(groups.every((g) => g.kind === 'week')).toBe(true)
    const [recent, old] = groups
    if (recent.kind !== 'week' || old.kind !== 'week') throw new Error('expected week groups')
    expect(recent.start).toBe('2026-11-02')
    // 2026-08-01 is a Saturday — its week starts Mon 2026-07-27.
    expect(old.start).toBe('2026-07-27')
    expect(old.end).toBe('2026-08-02')
    expect(old.average).toBeCloseTo(170.0, 5)
  })

  it('averages only the days present in a week', () => {
    const entries = [entry('2026-11-02', 160.0), entry('2026-11-06', 162.0)]
    const groups = groupWeightHistory(entries, '2026-11-11')

    expect(groups).toHaveLength(1)
    const week = groups[0]
    if (week.kind !== 'week') throw new Error('expected a week group')
    expect(week.average).toBeCloseTo(161.0, 5)
  })

  it('treats Monday as the first day of the current week', () => {
    // Anchor on a Monday: only that Monday is loose, Sunday before collapses.
    const entries = [entry('2026-11-08', 160.0), entry('2026-11-09', 159.0)]
    const groups = groupWeightHistory(entries, '2026-11-09')

    expect(groups.map((g) => g.kind)).toEqual(['day', 'week'])
    const week = groups[1]
    if (week.kind !== 'week') throw new Error('expected a week group')
    expect(week.start).toBe('2026-11-02')
  })

  it('treats Sunday as the last day of the current week', () => {
    // Anchor on a Sunday: the whole Mon–Sun week stays loose.
    const entries = [entry('2026-11-09', 159.0), entry('2026-11-15', 158.0)]
    const groups = groupWeightHistory(entries, '2026-11-15')

    expect(groups.map((g) => g.kind)).toEqual(['day', 'day'])
  })

  it('keeps a weigh-in dated after the anchor as a loose day', () => {
    const entries = [entry('2026-11-12', 159.0), entry('2026-10-20', 165.0)]
    const groups = groupWeightHistory(entries, '2026-11-11')

    expect(groups[0]).toMatchObject({ kind: 'day' })
    expect(groups[1].kind).toBe('week')
  })
})
