import { describe, expect, it } from 'vitest';
import { cycleNumber, getCycleAt, getMoonState, getNextCycle, seasonAt, PHASE_NAMES } from './moon';

// Reference calendar: U.S. Naval Observatory, "Dates of Primary Phases of the Moon", Universal Time.
// https://aa.usno.navy.mil/calculated/moon/phases (years 2026 and 2027)
const REF_NEW = [
  '2026-01-18T19:52', '2026-02-17T12:01', '2026-03-19T01:23', '2026-04-17T11:52',
  '2026-05-16T20:01', '2026-06-15T02:54', '2026-07-14T09:43', '2026-08-12T17:37',
  '2026-09-11T03:27', '2026-10-10T15:50', '2026-11-09T07:02', '2026-12-09T00:52',
  '2027-01-07T20:24', '2027-02-06T15:56', '2027-03-08T09:29', '2027-04-06T23:51',
  '2027-05-06T10:58', '2027-06-04T19:40', '2027-07-04T03:02', '2027-08-02T10:05',
  '2027-08-31T17:41', '2027-09-30T02:36', '2027-10-29T13:36', '2027-11-28T03:24',
  '2027-12-27T20:12',
].map((s) => new Date(`${s}Z`));

const REF_FULL = [
  '2026-01-03T10:03', '2026-02-01T22:09', '2026-03-03T11:38', '2026-04-02T02:12',
  '2026-05-01T17:23', '2026-05-31T08:45', '2026-06-29T23:56', '2026-07-29T14:36',
  '2026-08-28T04:18', '2026-09-26T16:49', '2026-10-26T04:12', '2026-11-24T14:53',
  '2026-12-24T01:28',
  '2027-01-22T12:17', '2027-02-20T23:23', '2027-03-22T10:44', '2027-04-20T22:27',
  '2027-05-20T10:59', '2027-06-19T00:44', '2027-07-18T15:45', '2027-08-17T07:29',
  '2027-09-15T23:03', '2027-10-15T13:47', '2027-11-14T03:26', '2027-12-13T16:09',
].map((s) => new Date(`${s}Z`));

const TOLERANCE_MS = 3 * 60_000; // the table is rounded to the minute
const HOUR = 3_600_000;
const DAY = 86_400_000;

describe('moon calendar against USNO', () => {
  it('has 25 new moons and 25 full moons in the reference (24 complete cycles)', () => {
    expect(REF_NEW).toHaveLength(25);
    expect(REF_FULL).toHaveLength(25);
  });

  it.each(REF_NEW.map((d, i) => [i, d] as const))('cycle %i starts at the reference new moon', (_i, ref) => {
    const cycle = getCycleAt(new Date(ref.getTime() + 2 * DAY));
    expect(Math.abs(cycle.start.getTime() - ref.getTime())).toBeLessThanOrEqual(TOLERANCE_MS);
  });

  it('each cycle ends at the next reference new moon', () => {
    for (let i = 0; i < REF_NEW.length - 1; i++) {
      const cycle = getCycleAt(new Date(REF_NEW[i].getTime() + HOUR));
      expect(Math.abs(cycle.end.getTime() - REF_NEW[i + 1].getTime())).toBeLessThanOrEqual(TOLERANCE_MS);
    }
  });

  it('the full moon inside each cycle matches the reference', () => {
    for (let i = 0; i < REF_NEW.length - 1; i++) {
      const refFull = REF_FULL.find((f) => f.getTime() > REF_NEW[i].getTime())!;
      const cycle = getCycleAt(new Date(REF_NEW[i].getTime() + HOUR));
      expect(Math.abs(cycle.fullMoon.getTime() - refFull.getTime())).toBeLessThanOrEqual(TOLERANCE_MS);
    }
  });
});

describe('cycle and phase structure', () => {
  const sample = getCycleAt(new Date('2026-12-15T12:00:00Z'));

  it('has four contiguous phases named Seed, Build, Harvest, Release', () => {
    expect(sample.phases.map((p) => p.name)).toEqual([...PHASE_NAMES]);
    expect(sample.phases.map((p) => p.index)).toEqual([1, 2, 3, 4]);
    expect(sample.phases[0].start.getTime()).toBe(sample.start.getTime());
    for (let k = 0; k < 3; k++) expect(sample.phases[k].end.getTime()).toBe(sample.phases[k + 1].start.getTime());
    expect(sample.phases[3].end.getTime()).toBe(sample.end.getTime());
  });

  it('keeps every phase between 5.5 and 9 days across all reference cycles', () => {
    for (let i = 0; i < REF_NEW.length - 1; i++) {
      const c = getCycleAt(new Date(REF_NEW[i].getTime() + HOUR));
      for (const p of c.phases) {
        const days = (p.end.getTime() - p.start.getTime()) / DAY;
        expect(days).toBeGreaterThan(5.5);
        expect(days).toBeLessThan(9);
      }
    }
  });

  it('puts a moment exactly on a new moon in the new cycle, and one millisecond before in the old', () => {
    const at = getCycleAt(new Date('2026-12-20T00:00:00Z')).start;
    const onIt = getCycleAt(at);
    const justBefore = getCycleAt(new Date(at.getTime() - 1));
    expect(onIt.start.getTime()).toBe(at.getTime());
    expect(justBefore.end.getTime()).toBe(at.getTime());
    expect(justBefore.start.getTime()).toBeLessThan(at.getTime());
  });

  it('reports the right phase one hour into each phase', () => {
    for (const p of sample.phases) {
      const st = getMoonState(new Date(p.start.getTime() + HOUR), { firstCycleStart: sample.start });
      expect(st.phase.index).toBe(p.index);
    }
  });

  it('getNextCycle starts where the previous one ends', () => {
    const next = getNextCycle(sample);
    expect(next.start.getTime()).toBe(sample.end.getTime());
  });
});

describe('cycle numbers', () => {
  it('counts the chosen first cycle as 1, the one before as 0 and the one after as 2', () => {
    const first = getCycleAt(new Date('2026-12-15T00:00:00Z'));
    const before = getCycleAt(new Date(first.start.getTime() - DAY));
    const after = getNextCycle(first);
    expect(cycleNumber(first.start, first.start)).toBe(1);
    expect(cycleNumber(before.start, first.start)).toBe(0);
    expect(cycleNumber(after.start, first.start)).toBe(2);
  });

  it('steps by exactly one per cycle across 40 cycles', () => {
    const first = getCycleAt(new Date('2026-12-15T00:00:00Z'));
    let c = first;
    for (let n = 1; n <= 40; n++) {
      expect(cycleNumber(c.start, first.start)).toBe(n);
      c = getNextCycle(c);
    }
  });

  it('getMoonState flags the time before the first cycle begins', () => {
    const next = getNextCycle(getCycleAt(new Date('2026-12-07T10:00:00Z')));
    const st = getMoonState(new Date('2026-12-07T10:00:00Z'), { firstCycleStart: next.start });
    expect(st.beforeFirstCycle).toBe(true);
    expect(st.cycleNumber).toBe(0);
    expect(Math.round(st.msUntilFirstCycle / HOUR)).toBe(Math.round((next.start.getTime() - Date.parse('2026-12-07T10:00:00Z')) / HOUR));
  });
});

describe('seasons', () => {
  it('uses solstice and equinox dates for the northern hemisphere', () => {
    expect(seasonAt(new Date('2026-12-09T00:52:00Z'))).toBe('Autumn'); // before the 21 December solstice
    expect(seasonAt(new Date('2026-12-22T00:00:00Z'))).toBe('Winter');
    expect(seasonAt(new Date('2027-01-10T00:00:00Z'))).toBe('Winter');
    expect(seasonAt(new Date('2027-03-25T00:00:00Z'))).toBe('Spring');
    expect(seasonAt(new Date('2027-06-25T00:00:00Z'))).toBe('Summer');
    expect(seasonAt(new Date('2026-11-09T07:02:00Z'))).toBe('Autumn');
  });

  it('flips for the southern hemisphere', () => {
    expect(seasonAt(new Date('2026-12-22T00:00:00Z'), 'south')).toBe('Summer');
    expect(seasonAt(new Date('2027-06-25T00:00:00Z'), 'south')).toBe('Winter');
  });

  it('tags the cycle with the season it starts in', () => {
    const dec = getCycleAt(new Date('2026-12-15T00:00:00Z'));
    expect(dec.season).toBe('Autumn'); // starts 9 Dec, solstice is 21 Dec
    const jan = getCycleAt(new Date('2027-01-15T00:00:00Z'));
    expect(jan.season).toBe('Winter');
  });
});

describe('full-moon names', () => {
  const nameFor = (iso: string) => getCycleAt(new Date(iso), { timeZone: 'UTC' }).moonName;
  it('names cycles after their full moon', () => {
    expect(nameFor('2026-01-25T00:00:00Z')).toBe('Snow'); // cycle from 18 Jan, full 1 Feb
    expect(nameFor('2026-11-15T00:00:00Z')).toBe('Beaver'); // full 24 Nov
    expect(nameFor('2026-12-15T00:00:00Z')).toBe('Cold'); // full 24 Dec
    expect(nameFor('2027-01-15T00:00:00Z')).toBe('Wolf'); // full 22 Jan
    expect(nameFor('2026-04-25T00:00:00Z')).toBe('Flower'); // full 1 May
  });
  it('calls the second full moon in a calendar month Blue', () => {
    expect(nameFor('2026-05-25T00:00:00Z')).toBe('Blue'); // full 31 May, after 1 May
  });
});
