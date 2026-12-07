import type { LunarDB } from './db';
import type { Cycle, PhaseRow } from './types';
import { cycleNumber, getCycleAt, type MoonOptions } from '../moon/moon';

/**
 * Cycles and phases are generated on demand from the moon maths and cached here,
 * so tasks can point at a phase row. Calling this twice never duplicates rows.
 */
export async function ensureCycleRows(
  db: LunarDB,
  at: Date,
  firstCycleStart: Date,
  opts: MoonOptions = {},
): Promise<{ cycle: Cycle & { id: number }; phases: (PhaseRow & { id: number })[] }> {
  const span = getCycleAt(at, opts);
  const startISO = span.start.toISOString();
  const number = cycleNumber(span.start, firstCycleStart);

  return db.transaction('rw', db.cycles, db.phases, async () => {
    let cycle = await db.cycles.where('startDate').equals(startISO).first();
    if (!cycle) {
      const id = await db.cycles.add({
        number,
        startDate: startISO,
        endDate: span.end.toISOString(),
        season: span.season,
        moonName: span.moonName,
      });
      cycle = (await db.cycles.get(id))!;
    } else if (cycle.number !== number) {
      await db.cycles.update(cycle.id!, { number });
      cycle = { ...cycle, number };
    }
    const cycleId = cycle.id!;

    for (const p of span.phases) {
      const exists = await db.phases.where('[cycleId+index]').equals([cycleId, p.index]).first();
      if (!exists) {
        await db.phases.add({
          cycleId,
          index: p.index,
          name: p.name,
          startDate: p.start.toISOString(),
          endDate: p.end.toISOString(),
        });
      }
    }
    const phases = await db.phases.where('cycleId').equals(cycleId).sortBy('index');
    return { cycle: cycle as Cycle & { id: number }, phases: phases as (PhaseRow & { id: number })[] };
  });
}
