import type { LunarDB } from './db';

export const BACKUP_FORMAT = 'lunar-cycle-companion';
export const BACKUP_VERSION = 1;

export interface Backup {
  format: typeof BACKUP_FORMAT;
  version: number;
  exportedAt: string;
  tables: Record<string, unknown[]>;
}

export class BackupError extends Error {}

/** Every table, every row, with ids kept. */
export async function exportBackup(db: LunarDB, now = new Date()): Promise<Backup> {
  const tables: Record<string, unknown[]> = {};
  await db.transaction('r', db.tables, async () => {
    for (const t of db.tables) tables[t.name] = await t.toArray();
  });
  return { format: BACKUP_FORMAT, version: BACKUP_VERSION, exportedAt: now.toISOString(), tables };
}

/** Throws BackupError, touching nothing, if the data is not a usable backup. */
export function validateBackup(data: unknown, db: LunarDB): Backup {
  if (typeof data !== 'object' || data === null) throw new BackupError('This file is not a backup.');
  const b = data as Partial<Backup>;
  if (b.format !== BACKUP_FORMAT) throw new BackupError('This file is not a Lunar Cycle Companion backup.');
  if (typeof b.version !== 'number' || b.version > BACKUP_VERSION) {
    throw new BackupError('This backup was made by a newer version of the app.');
  }
  if (typeof b.tables !== 'object' || b.tables === null) throw new BackupError('The backup has no tables.');
  const known = new Set(db.tables.map((t) => t.name));
  for (const [name, rows] of Object.entries(b.tables)) {
    if (!known.has(name)) throw new BackupError(`The backup has an unknown table: ${name}.`);
    if (!Array.isArray(rows)) throw new BackupError(`The table ${name} is not a list.`);
  }
  return b as Backup;
}

/**
 * Replaces everything in the database with the backup, in one transaction.
 * If any row fails, nothing changes.
 */
export async function importBackup(db: LunarDB, data: unknown): Promise<{ tables: number; rows: number }> {
  const backup = validateBackup(data, db);
  let rows = 0;
  await db.transaction('rw', db.tables, async () => {
    for (const t of db.tables) {
      await t.clear();
      const incoming = backup.tables[t.name] ?? [];
      if (incoming.length) await t.bulkAdd(incoming as never[]);
      rows += incoming.length;
    }
  });
  return { tables: db.tables.length, rows };
}

export function backupFilename(now = new Date()): string {
  return `lunar-companion-backup-${now.toISOString().slice(0, 10)}.json`;
}

/** Browser only: saves the backup as a file. */
export async function downloadBackup(db: LunarDB): Promise<string> {
  const backup = await exportBackup(db);
  const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = backupFilename();
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return a.download;
}

/** Browser only: reads a chosen backup file and restores it. */
export async function restoreFromFile(db: LunarDB, file: File): Promise<{ tables: number; rows: number }> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(await file.text());
  } catch {
    throw new BackupError('This file could not be read as JSON.');
  }
  return importBackup(db, parsed);
}
