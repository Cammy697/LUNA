import type { Hemisphere, PhaseIndex, PhaseName, Season } from '../moon/moon';

// All dates are ISO strings so the whole database survives a JSON round trip.
// Days (dailyFocus, recurringLog, timeLog) use local YYYY-MM-DD keys.

export type Priority = 'low' | 'med' | 'high';
export type Difficulty = 'trivial' | 'easy' | 'medium' | 'hard';
export type TaskStatus = 'open' | 'done';
export type ProjectStatus = 'active' | 'paused' | 'done';

export interface Cycle {
  id?: number;
  number: number;
  startDate: string; // new moon, unique
  endDate: string;
  season: Season;
  moonName: string;
  intention?: string;
  oneThing?: string;
  oneThingAchieved?: boolean;
}

export interface PhaseRow {
  id?: number;
  cycleId: number;
  index: PhaseIndex;
  name: PhaseName;
  startDate: string;
  endDate: string;
  oneThing?: string;
  oneThingAchieved?: boolean;
  drawnCard?: string;
}

export interface Container {
  id?: number;
  name: string;
  icon: string;
  /** Minutes of focused work wanted per phase. null means no goal. */
  goalMinutesPerPhase: number | null;
  sortOrder: number;
}

export interface Project {
  id?: number;
  name: string;
  containerId: number | null;
  deadline: string | null;
  status: ProjectStatus;
  notes: string;
  createdAt: string;
}

export interface Task {
  id?: number;
  title: string;
  notes: string;
  deadline: string | null;
  status: TaskStatus;
  priority: Priority;
  difficulty: Difficulty;
  estimateMinutes: number | null;
  containerId: number | null;
  projectId: number | null;
  cycleId: number | null;
  /** null while the task sits in the Parking Lot. */
  phaseId: number | null;
  createdAt: string;
  completedAt: string | null;
}

export interface Recurring {
  id?: number;
  title: string;
  kind: 'daily' | 'habit';
  difficulty: Difficulty;
  containerId: number | null;
  /** 'every-day', or the phase-day numbers (1-based) it falls on. */
  schedule: 'every-day' | number[];
  createdAt: string;
}

export interface RecurringLog {
  id?: number;
  recurringId: number;
  date: string;
  phaseId: number | null;
  count: number;
}

export interface TimeLog {
  id?: number;
  taskId: number | null;
  containerId: number | null;
  minutes: number;
  date: string;
  source: 'timer' | 'estimate';
}

export interface DailyFocus {
  date: string; // local YYYY-MM-DD, unique key
  taskId?: number | null;
  text?: string;
  focusBlockStart?: string | null;
  focusBlockMinutes: number;
  completed: boolean;
  carriedFrom?: string | null;
}

export interface LedgerEntry {
  id?: number;
  date: string;
  /** Positive earns Moon Light, negative spends it. The balance is the sum, never stored. */
  amount: number;
  reason: string;
  refId?: number | null;
}

export interface Reward {
  id?: number;
  title: string;
  cost: number;
  createdAt: string;
}

export interface AlmanacCard {
  id?: number;
  cycleId: number;
  cardKey: string;
  earnedAt: string;
}

export interface ChatMessage {
  id?: number;
  taskId?: number | null;
  projectId?: number | null;
  role: 'user' | 'assistant';
  content: string;
  createdAt: string;
}

export interface Setting {
  key: string;
  value: unknown;
}

export interface AppSettings {
  /** New moon at the start of the cycle you call Cycle 1. */
  firstCycleStart: string;
  hemisphere: Hemisphere;
  timeZone: string;
  rewardsEnabled: boolean;
  esotericEnabled: boolean;
  notificationsEnabled: boolean;
  reminderLeadTimeDays: number;
  theme: 'dark';
}
