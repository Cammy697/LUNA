import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { db } from './db/db';
import { getSettings, initialiseApp } from './db/seed';
import { ensureCycleRows } from './db/cycles';
import { BackupError, downloadBackup, restoreFromFile } from './db/backup';
import type { AppSettings } from './db/types';
import { getCycleAt, getMoonState, getNextCycle, PHASE_NAMES, DAY_MS, type CycleSpan } from './moon/moon';
import { MoonGlyph } from './components/MoonGlyph';

function useNow(intervalMs = 60_000): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), intervalMs);
    const onVisible = () => document.visibilityState === 'visible' && setNow(new Date());
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [intervalMs]);
  return now;
}

function fmtDay(d: Date, timeZone: string): string {
  return new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone }).format(d);
}

function fmtShort(d: Date, timeZone: string): string {
  return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone }).format(d);
}

function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? '' : 's'}`;
}

export default function App() {
  const now = useNow();
  const [settings, setSettings] = useState<AppSettings | null | undefined>(undefined);

  const load = useCallback(async () => setSettings(await getSettings(db)), []);
  useEffect(() => {
    void load();
  }, [load]);

  if (settings === undefined) return <main className="page" aria-busy="true" />;

  return (
    <main className="page">
      <IosInstallHint />
      {settings === null ? <FirstRun now={now} onDone={load} /> : <Now now={now} settings={settings} />}
      {settings !== null && <Backup onRestored={load} />}
    </main>
  );
}

function FirstRun({ now, onDone }: { now: Date; onDone: () => Promise<void> }) {
  const tz = useMemo(() => Intl.DateTimeFormat().resolvedOptions().timeZone, []);
  const current = useMemo(() => getCycleAt(now, { timeZone: tz }), [now, tz]);
  const next = useMemo(() => getNextCycle(current, { timeZone: tz }), [current, tz]);

  async function choose(c: CycleSpan) {
    try {
      // Ask the browser to keep this data when storage is tight. Not all browsers will agree.
      await navigator.storage?.persist?.();
    } catch {
      /* ignore */
    }
    await initialiseApp(db, { firstCycleStart: c.start, timeZone: tz });
    await onDone();
  }

  const option = (label: string, c: CycleSpan) => (
    <button className="choice" onClick={() => void choose(c)}>
      <strong>{label}</strong>
      <span>
        {c.moonName} Moon cycle, {fmtDay(c.start, tz)} to {fmtDay(c.end, tz)}
      </span>
    </button>
  );

  return (
    <section className="card" aria-labelledby="first-run">
      <h1 id="first-run">Start your first cycle</h1>
      <p className="muted">Pick the new moon your Cycle 1 begins on. You can start with the cycle already running, or wait for the next one.</p>
      <div className="choices">
        {option('Start with the current cycle', current)}
        {option('Start at the next new moon', next)}
      </div>
    </section>
  );
}

function Now({ now, settings }: { now: Date; settings: AppSettings }) {
  const firstCycleStart = useMemo(() => new Date(settings.firstCycleStart), [settings.firstCycleStart]);
  const tz = settings.timeZone;
  const state = useMemo(
    () => getMoonState(now, { firstCycleStart, hemisphere: settings.hemisphere, timeZone: tz }),
    [now, firstCycleStart, settings.hemisphere, tz],
  );

  // Cache this cycle's rows so tasks can point at a phase from Build 1 onward.
  const cycleKey = state.cycle.start.toISOString();
  useEffect(() => {
    void ensureCycleRows(db, state.cycle.start, firstCycleStart, { hemisphere: settings.hemisphere, timeZone: tz });
  }, [cycleKey, firstCycleStart, settings.hemisphere, tz, state.cycle.start]);

  const { cycle, phase } = state;
  const daysToFirst = Math.max(1, Math.ceil(state.msUntilFirstCycle / DAY_MS));
  const firstCycle = state.beforeFirstCycle ? getNextCycle(cycle, { hemisphere: settings.hemisphere, timeZone: tz }) : null;

  return (
    <section className="card hero" aria-labelledby="now-title">
      <div className="hero-top">
        <MoonGlyph angle={state.moonAngle} />
        <div>
          {state.beforeFirstCycle && firstCycle ? (
            <>
              <h1 id="now-title">Cycle 1 begins in {plural(daysToFirst, 'day')}</h1>
              <p className="muted">
                {fmtDay(firstCycle.start, tz)} · {firstCycle.moonName} Moon cycle · {firstCycle.season}
              </p>
            </>
          ) : (
            <>
              <h1 id="now-title">
                <span className="nowrap">Cycle {state.cycleNumber},</span>{' '}
                <span className="nowrap">
                  Phase {phase.index}: {phase.name}
                </span>
              </h1>
              <p className="lead">
                {plural(state.daysLeftInPhase, 'day')} left in phase
                <span className="muted"> · ends {fmtDay(phase.end, tz)}</span>
              </p>
            </>
          )}
        </div>
      </div>

      {!state.beforeFirstCycle && (
        <p className="muted line">
          {cycle.season} · {cycle.moonName} Moon cycle · day {state.dayOfCycle}
        </p>
      )}

      <ol className="phases" aria-label="Phases of this cycle">
        {cycle.phases.map((p, i) => {
          const done = now.getTime() >= p.end.getTime();
          const active = p.index === phase.index;
          const fill = done ? 1 : active ? Math.min(1, Math.max(0, state.phaseProgress)) : 0;
          return (
            <li key={p.index} className={active ? 'active' : done ? 'done' : ''} aria-current={active ? 'step' : undefined}>
              <span className="bar">
                <span className="fill" style={{ width: `${fill * 100}%` }} />
              </span>
              <span className="pname">{PHASE_NAMES[i]}</span>
              <span className="pdate muted">{fmtShort(p.start, tz)}</span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function Backup({ onRestored }: { onRestored: () => Promise<void> }) {
  const [message, setMessage] = useState<string>('');
  const input = useRef<HTMLInputElement>(null);

  async function doExport() {
    try {
      const name = await downloadBackup(db);
      setMessage(`Saved ${name}`);
    } catch {
      setMessage('Could not create the backup.');
    }
  }

  async function doImport(file: File | undefined) {
    if (!file) return;
    if (!window.confirm('Restoring replaces everything in the app with this backup. Continue?')) return;
    try {
      const { rows } = await restoreFromFile(db, file);
      setMessage(`Restored ${rows} items.`);
      await onRestored();
    } catch (e) {
      setMessage(e instanceof BackupError ? e.message : 'The restore failed and nothing was changed.');
    } finally {
      if (input.current) input.current.value = '';
    }
  }

  return (
    <section className="backup" aria-labelledby="backup-title">
      <h2 id="backup-title">Backup</h2>
      <p className="muted">Your data lives only on this device. Save a backup file every week.</p>
      <div className="row">
        <button className="btn" onClick={() => void doExport()}>
          Export backup
        </button>
        <button className="btn" onClick={() => input.current?.click()}>
          Import backup
        </button>
        <input ref={input} type="file" accept="application/json,.json" hidden onChange={(e) => void doImport(e.target.files?.[0])} />
      </div>
      <p className="muted status" role="status">
        {message}
      </p>
    </section>
  );
}

function IosInstallHint() {
  const [hidden, setHidden] = useState(() => {
    try {
      return localStorage.getItem('hideIosHint') === '1';
    } catch {
      return false;
    }
  });
  const ua = navigator.userAgent;
  const isIos = /iPad|iPhone|iPod/.test(ua) || (ua.includes('Mac') && 'ontouchend' in document);
  const standalone = window.matchMedia?.('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
  if (!isIos || standalone || hidden) return null;
  return (
    <div className="hint" role="note">
      <span>To install: tap the Share button, then Add to Home Screen.</span>
      <button
        className="btn small"
        onClick={() => {
          try {
            localStorage.setItem('hideIosHint', '1');
          } catch {
            /* ignore */
          }
          setHidden(true);
        }}
      >
        Got it
      </button>
    </div>
  );
}
