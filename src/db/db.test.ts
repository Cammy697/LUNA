import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { LunarDB } from './db';
import { DEFAULT_CONTAINERS, getSettings, initialiseApp } from './seed';
import { ensureCycleRows } from './cycles';
import { BackupError, exportBackup, importBackup } from './backup';
import { getCycleAt } from '../moon/moon';

let db: LunarDB;
beforeEach(() => {
  db = new LunarDB(`test-${Math.random().toString(36).slice(2)}`);
});
afterEach(async () => {
  db.close();
  await db.delete();
});

const first = getCycleAt(new Date('2026-12-15T00:00:00Z')).start;
const norm = (rows: unknown[]) => JSON.parse(JSON.stringify(rows));

describe('first-run setup', () => {
  it('reports no settings before setup', async () => {
    expect(await getSettings(db)).toBeNull();
  });

  it('writes settings and the five starting containers, once', async () => {
    await initialiseApp(db, { firstCycleStart: first, timeZone: 'Europe/London' });
    await initialiseApp(db, { firstCycleStart: new Date('2030-01-01T00:00:00Z'), timeZone: 'UTC' });
    const s = await getSettings(db);
    expect(s?.firstCycleStart).toBe(first.toISOString());
    expect(s?.timeZone).toBe('Europe/London');
    expect(await db.containers.count()).toBe(DEFAULT_CONTAINERS.length);
    const all = await db.containers.toArray();
    expect(all.find((c) => c.name === 'Content')?.goalMinutesPerPhase).toBe(720);
    expect(all.find((c) => c.name === 'Training')?.goalMinutesPerPhase).toBe(480);
  });
});

describe('cycle and phase rows', () => {
  it('creates one cycle and four phases, and never duplicates them', async () => {
    const at = new Date('2026-12-15T12:00:00Z');
    const a = await ensureCycleRows(db, at, first);
    const b = await ensureCycleRows(db, new Date('2026-12-20T12:00:00Z'), first);
    expect(a.cycle.id).toBe(b.cycle.id);
    expect(a.cycle.number).toBe(1);
    expect(await db.cycles.count()).toBe(1);
    expect(await db.phases.count()).toBe(4);
    expect(a.phases.map((p) => p.name)).toEqual(['Seed', 'Build', 'Harvest', 'Release']);
    expect(a.cycle.moonName).toBe('Cold');
  });

  it('numbers the next cycle 2', async () => {
    const next = getCycleAt(new Date('2027-01-15T00:00:00Z'));
    const r = await ensureCycleRows(db, next.start, first);
    expect(r.cycle.number).toBe(2);
  });
});

describe('backup', () => {
  async function fill() {
    await initialiseApp(db, { firstCycleStart: first, timeZone: 'Europe/London' });
    const { cycle, phases } = await ensureCycleRows(db, new Date('2026-12-15T12:00:00Z'), first);
    const now = '2026-12-15T12:00:00.000Z';
    await db.projects.add({ name: 'Website', containerId: 1, deadline: null, status: 'active', notes: 'n', createdAt: now });
    await db.tasks.bulkAdd([
      { title: 'Plan shoot', notes: '', deadline: '2026-12-20', status: 'open', priority: 'high', difficulty: 'medium', estimateMinutes: 90, containerId: 1, projectId: 1, cycleId: cycle.id, phaseId: phases[0].id, createdAt: now, completedAt: null },
      { title: 'Parked idea', notes: 'later', deadline: null, status: 'open', priority: 'low', difficulty: 'easy', estimateMinutes: null, containerId: null, projectId: null, cycleId: null, phaseId: null, createdAt: now, completedAt: null },
    ]);
    await db.recurring.add({ title: 'Stretch', kind: 'daily', difficulty: 'trivial', containerId: 4, schedule: [1, 3, 5], createdAt: now });
    await db.dailyFocus.add({ date: '2026-12-15', taskId: 1, focusBlockMinutes: 240, completed: false });
    await db.ledger.bulkAdd([
      { date: '2026-12-15', amount: 25, reason: 'ONE Thing' },
      { date: '2026-12-15', amount: -10, reason: 'reward' },
    ]);
    await db.rewards.add({ title: '1h games', cost: 10, createdAt: now });
  }

  it('restores every table exactly after a JSON round trip, including the Moon Light balance', async () => {
    await fill();
    const json = JSON.stringify(await exportBackup(db));
    const before: Record<string, unknown[]> = {};
    for (const t of db.tables) before[t.name] = norm(await t.toArray());

    for (const t of db.tables) await t.clear();
    expect(await db.tasks.count()).toBe(0);

    const result = await importBackup(db, JSON.parse(json));
    expect(result.rows).toBeGreaterThan(10);
    for (const t of db.tables) expect(norm(await t.toArray())).toEqual(before[t.name]);

    const balance = (await db.ledger.toArray()).reduce((sum, e) => sum + e.amount, 0);
    expect(balance).toBe(15);
  });

  it('restores into a brand new database', async () => {
    await fill();
    const json = JSON.stringify(await exportBackup(db));
    const other = new LunarDB(`test-other-${Math.random().toString(36).slice(2)}`);
    try {
      await importBackup(other, JSON.parse(json));
      expect(await other.tasks.count()).toBe(2);
      expect((await other.tasks.toArray()).map((t) => t.title).sort()).toEqual(['Parked idea', 'Plan shoot']);
      expect((await getSettings(other))?.timeZone).toBe('Europe/London');
    } finally {
      other.close();
      await other.delete();
    }
  });

  it('rejects bad files and leaves existing data untouched', async () => {
    await fill();
    const count = await db.tasks.count();
    await expect(importBackup(db, null)).rejects.toBeInstanceOf(BackupError);
    await expect(importBackup(db, { format: 'something-else' })).rejects.toBeInstanceOf(BackupError);
    await expect(importBackup(db, { format: 'lunar-cycle-companion', version: 99, tables: {} })).rejects.toBeInstanceOf(BackupError);
    await expect(importBackup(db, { format: 'lunar-cycle-companion', version: 1, tables: { nope: [] } })).rejects.toBeInstanceOf(BackupError);
    expect(await db.tasks.count()).toBe(count);
  });

  it('rolls back completely if a row in the file is invalid', async () => {
    await fill();
    const backup = await exportBackup(db);
    // Two cycles with the same start date break the unique index and must abort the whole import.
    const cyc = backup.tables.cycles[0] as Record<string, unknown>;
    backup.tables.cycles = [cyc, { ...cyc, id: 99 }];
    const taskCount = await db.tasks.count();
    await expect(importBackup(db, JSON.parse(JSON.stringify(backup)))).rejects.toThrow();
    expect(await db.tasks.count()).toBe(taskCount);
    expect(await db.cycles.count()).toBe(1);
  });
});
