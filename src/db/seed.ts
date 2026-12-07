import type { LunarDB } from './db';
import type { AppSettings, Container } from './types';
import type { Hemisphere } from '../moon/moon';

export const DEFAULT_CONTAINERS: Omit<Container, 'id'>[] = [
  { name: 'Content', icon: '🎭', goalMinutesPerPhase: 12 * 60, sortOrder: 0 },
  { name: 'Freelance', icon: '📝', goalMinutesPerPhase: null, sortOrder: 1 },
  { name: 'Work', icon: '💻', goalMinutesPerPhase: null, sortOrder: 2 },
  { name: 'Training', icon: '🥊', goalMinutesPerPhase: 8 * 60, sortOrder: 3 },
  { name: 'SideQuests', icon: '🐉', goalMinutesPerPhase: null, sortOrder: 4 },
];

export function defaultTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

export interface InitOptions {
  /** New moon that starts the cycle you want to call Cycle 1. */
  firstCycleStart: Date;
  hemisphere?: Hemisphere;
  timeZone?: string;
}

/** Writes first-run settings and the starting containers. Safe to call twice: it never overwrites. */
export async function initialiseApp(db: LunarDB, opts: InitOptions): Promise<void> {
  const defaults: AppSettings = {
    firstCycleStart: opts.firstCycleStart.toISOString(),
    hemisphere: opts.hemisphere ?? 'north',
    timeZone: opts.timeZone ?? defaultTimeZone(),
    rewardsEnabled: false,
    esotericEnabled: false,
    notificationsEnabled: false,
    reminderLeadTimeDays: 1,
    theme: 'dark',
  };
  await db.transaction('rw', db.settings, db.containers, async () => {
    if ((await db.settings.get('firstCycleStart')) === undefined) {
      await db.settings.bulkPut(Object.entries(defaults).map(([key, value]) => ({ key, value })));
    }
    if ((await db.containers.count()) === 0) {
      await db.containers.bulkAdd(DEFAULT_CONTAINERS.map((c) => ({ ...c })));
    }
  });
}

/** Reads settings, or null before first-run setup is done. */
export async function getSettings(db: LunarDB): Promise<AppSettings | null> {
  const rows = await db.settings.toArray();
  if (!rows.some((r) => r.key === 'firstCycleStart')) return null;
  const map = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  return {
    firstCycleStart: map.firstCycleStart as string,
    hemisphere: (map.hemisphere as Hemisphere) ?? 'north',
    timeZone: (map.timeZone as string) ?? defaultTimeZone(),
    rewardsEnabled: (map.rewardsEnabled as boolean) ?? false,
    esotericEnabled: (map.esotericEnabled as boolean) ?? false,
    notificationsEnabled: (map.notificationsEnabled as boolean) ?? false,
    reminderLeadTimeDays: (map.reminderLeadTimeDays as number) ?? 1,
    theme: 'dark',
  };
}
