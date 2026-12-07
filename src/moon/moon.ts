// Moon cycle maths. Pure functions, no network, no storage.
// A cycle runs from one new moon to the next and is split at the two quarters
// and the full moon into four phases: Seed, Build, Harvest, Release.

import { MoonPhase, NextMoonQuarter, SearchMoonQuarter, Seasons } from 'astronomy-engine';
import type { MoonQuarter } from 'astronomy-engine';

export const DAY_MS = 86_400_000;
/** Mean length of a lunation. Used only to number cycles, never to find dates. */
export const SYNODIC_MS = 29.530588861 * DAY_MS;

export const PHASE_NAMES = ['Seed', 'Build', 'Harvest', 'Release'] as const;
export type PhaseName = (typeof PHASE_NAMES)[number];
export type PhaseIndex = 1 | 2 | 3 | 4;
export type Season = 'Spring' | 'Summer' | 'Autumn' | 'Winter';
export type Hemisphere = 'north' | 'south';

/** Traditional full-moon names by calendar month (northern-hemisphere almanac). */
export const MOON_NAMES = [
  'Wolf',
  'Snow',
  'Worm',
  'Pink',
  'Flower',
  'Strawberry',
  'Buck',
  'Sturgeon',
  'Harvest',
  "Hunter's",
  'Beaver',
  'Cold',
] as const;

export interface PhaseSpan {
  index: PhaseIndex;
  name: PhaseName;
  start: Date;
  end: Date;
}

export interface CycleSpan {
  start: Date;
  end: Date;
  phases: [PhaseSpan, PhaseSpan, PhaseSpan, PhaseSpan];
  fullMoon: Date;
  /** "Blue" when this full moon is the second in its calendar month. */
  moonName: string;
  /** Season in which the cycle starts. */
  season: Season;
}

export interface MoonOptions {
  hemisphere?: Hemisphere;
  /** IANA zone used to decide which calendar month a full moon falls in. Defaults to the device zone. */
  timeZone?: string;
}

interface Quarter {
  /** 0 new, 1 first quarter, 2 full, 3 last quarter */
  quarter: 0 | 1 | 2 | 3;
  time: Date;
}

function quartersBetween(from: Date, to: Date): Quarter[] {
  const out: Quarter[] = [];
  let mq: MoonQuarter = SearchMoonQuarter(from);
  while (mq.time.date.getTime() <= to.getTime()) {
    out.push({ quarter: mq.quarter as 0 | 1 | 2 | 3, time: mq.time.date });
    mq = NextMoonQuarter(mq);
  }
  return out;
}

function yearMonth(date: Date, timeZone?: string): { year: number; month: number } {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone, year: 'numeric', month: 'numeric' }).formatToParts(date);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return { year: get('year'), month: get('month') };
}

function moonNameFor(full: Date, previousFull: Date | undefined, timeZone?: string): string {
  const here = yearMonth(full, timeZone);
  if (previousFull) {
    const before = yearMonth(previousFull, timeZone);
    if (before.year === here.year && before.month === here.month) return 'Blue';
  }
  return MOON_NAMES[here.month - 1];
}

/** Season at a moment, by solstice and equinox. */
export function seasonAt(at: Date, hemisphere: Hemisphere = 'north'): Season {
  const s = Seasons(at.getUTCFullYear());
  const t = at.getTime();
  let northern: Season;
  if (t >= s.dec_solstice.date.getTime()) northern = 'Winter';
  else if (t >= s.sep_equinox.date.getTime()) northern = 'Autumn';
  else if (t >= s.jun_solstice.date.getTime()) northern = 'Summer';
  else if (t >= s.mar_equinox.date.getTime()) northern = 'Spring';
  else northern = 'Winter';
  if (hemisphere === 'north') return northern;
  const flip: Record<Season, Season> = { Spring: 'Autumn', Summer: 'Winter', Autumn: 'Spring', Winter: 'Summer' };
  return flip[northern];
}

/** The cycle that contains `at`. A moment exactly on a new moon belongs to the cycle that starts there. */
export function getCycleAt(at: Date, opts: MoonOptions = {}): CycleSpan {
  const qs = quartersBetween(new Date(at.getTime() - 75 * DAY_MS), new Date(at.getTime() + 40 * DAY_MS));
  let i = -1;
  for (let k = 0; k < qs.length; k++) {
    if (qs[k].quarter === 0 && qs[k].time.getTime() <= at.getTime()) i = k;
  }
  if (i < 2 || i + 4 >= qs.length) throw new Error('Moon search window too small');
  for (let k = 0; k < 5; k++) {
    if (qs[i + k].quarter !== k % 4) throw new Error('Unexpected moon quarter order');
  }
  const phases = [0, 1, 2, 3].map((k) => ({
    index: (k + 1) as PhaseIndex,
    name: PHASE_NAMES[k],
    start: qs[i + k].time,
    end: qs[i + k + 1].time,
  })) as CycleSpan['phases'];
  const start = qs[i].time;
  const fullMoon = qs[i + 2].time;
  return {
    start,
    end: qs[i + 4].time,
    phases,
    fullMoon,
    moonName: moonNameFor(fullMoon, qs[i - 2].time, opts.timeZone),
    season: seasonAt(start, opts.hemisphere),
  };
}

/** The cycle that follows `cycle`. */
export function getNextCycle(cycle: CycleSpan, opts: MoonOptions = {}): CycleSpan {
  return getCycleAt(cycle.end, opts);
}

/**
 * Cycle number counted from the cycle you chose as Cycle 1.
 * Rounding to the nearest mean lunation is safe because real lunations
 * differ from the mean by well under a day.
 */
export function cycleNumber(cycleStart: Date, firstCycleStart: Date): number {
  return Math.round((cycleStart.getTime() - firstCycleStart.getTime()) / SYNODIC_MS) + 1;
}

export interface MoonStateOptions extends MoonOptions {
  /** Start (new moon) of the cycle you call Cycle 1. */
  firstCycleStart: Date;
}

export interface MoonState {
  at: Date;
  cycle: CycleSpan;
  /** 1 or more once your first cycle has begun. 0 or less before it. */
  cycleNumber: number;
  /** True while `at` is before the start of Cycle 1. */
  beforeFirstCycle: boolean;
  msUntilFirstCycle: number;
  phase: PhaseSpan;
  msLeftInPhase: number;
  /** Whole days left in the phase, rounded up, never less than 1. */
  daysLeftInPhase: number;
  /** Day of the cycle, starting at 1. */
  dayOfCycle: number;
  /** 0 to 1 through the current phase. */
  phaseProgress: number;
  /** 0 to 1 through the whole cycle. */
  cycleProgress: number;
  /** Sun-moon angle in degrees: 0 new, 90 first quarter, 180 full, 270 last quarter. */
  moonAngle: number;
}

export function getMoonState(at: Date, opts: MoonStateOptions): MoonState {
  const cycle = getCycleAt(at, opts);
  const t = at.getTime();
  const phase = cycle.phases.find((p) => t >= p.start.getTime() && t < p.end.getTime()) ?? cycle.phases[3];
  const msLeftInPhase = phase.end.getTime() - t;
  const first = opts.firstCycleStart.getTime();
  return {
    at,
    cycle,
    cycleNumber: cycleNumber(cycle.start, opts.firstCycleStart),
    beforeFirstCycle: t < first,
    msUntilFirstCycle: Math.max(0, first - t),
    phase,
    msLeftInPhase,
    daysLeftInPhase: Math.max(1, Math.ceil(msLeftInPhase / DAY_MS)),
    dayOfCycle: Math.floor((t - cycle.start.getTime()) / DAY_MS) + 1,
    phaseProgress: (t - phase.start.getTime()) / (phase.end.getTime() - phase.start.getTime()),
    cycleProgress: (t - cycle.start.getTime()) / (cycle.end.getTime() - cycle.start.getTime()),
    moonAngle: MoonPhase(at),
  };
}
