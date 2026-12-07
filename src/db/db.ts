import Dexie, { type EntityTable } from 'dexie';
import type {
  AlmanacCard,
  ChatMessage,
  Container,
  Cycle,
  DailyFocus,
  LedgerEntry,
  PhaseRow,
  Project,
  Recurring,
  RecurringLog,
  Reward,
  Setting,
  Task,
  TimeLog,
} from './types';

export class LunarDB extends Dexie {
  cycles!: EntityTable<Cycle, 'id'>;
  phases!: EntityTable<PhaseRow, 'id'>;
  containers!: EntityTable<Container, 'id'>;
  projects!: EntityTable<Project, 'id'>;
  tasks!: EntityTable<Task, 'id'>;
  recurring!: EntityTable<Recurring, 'id'>;
  recurringLog!: EntityTable<RecurringLog, 'id'>;
  timeLog!: EntityTable<TimeLog, 'id'>;
  dailyFocus!: EntityTable<DailyFocus, 'date'>;
  ledger!: EntityTable<LedgerEntry, 'id'>;
  rewards!: EntityTable<Reward, 'id'>;
  almanac!: EntityTable<AlmanacCard, 'id'>;
  chatMessages!: EntityTable<ChatMessage, 'id'>;
  settings!: EntityTable<Setting, 'key'>;

  constructor(name = 'lunar-companion') {
    super(name);
    this.version(1).stores({
      cycles: '++id, &startDate, number',
      phases: '++id, cycleId, &[cycleId+index], startDate',
      containers: '++id, sortOrder',
      projects: '++id, containerId, status, deadline',
      tasks: '++id, status, deadline, containerId, projectId, cycleId, phaseId, priority, createdAt',
      recurring: '++id, kind',
      recurringLog: '++id, recurringId, date, phaseId, [recurringId+date]',
      timeLog: '++id, taskId, containerId, date',
      dailyFocus: 'date, taskId',
      ledger: '++id, date',
      rewards: '++id',
      almanac: '++id, &cycleId',
      chatMessages: '++id, taskId, projectId, createdAt',
      settings: 'key',
    });
  }
}

export const db = new LunarDB();
