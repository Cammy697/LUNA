# Lunar Cycle Companion

A moon-cycle companion to a paper planner. Local-first PWA: your data lives in IndexedDB on the device, nothing is sent anywhere.

This is **Build 0**: the foundation. It has the moon module, the full database schema, JSON backup and restore, and a bare Now screen.

## Run it

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # moon calendar and database tests
npm run build      # typecheck, then production build into dist/
npm run preview    # serve dist/ locally on http://localhost:4173
```

## Put it on your phone

The app must be served over HTTPS to install. Any static host works. Cloudflare Pages, Netlify and Vercel all have free tiers.

1. Push this folder to a GitHub repository.
2. Create a new project on the host from that repository.
3. Build command: `npm run build`. Output folder: `dist`.
4. Open the live link on your phone.
   - iPhone (Safari): Share, then Add to Home Screen.
   - Android (Chrome): menu, then Install app.

## Backup

Browsers can clear stored site data. Use Export backup on the Now screen every week and keep the file somewhere safe. Import backup restores everything in one step and changes nothing if the file is bad.

## Where things are

| Path | What it holds |
| --- | --- |
| `src/moon/moon.ts` | Cycle, phase, season and full-moon name from astronomy-engine, computed on the device |
| `src/moon/moon.test.ts` | Checks against the U.S. Naval Observatory calendar for 2026 and 2027 |
| `src/db/db.ts` | Dexie database with every table in the spec |
| `src/db/cycles.ts` | Caches the current cycle and its four phases as rows |
| `src/db/seed.ts` | First-run settings and the five starting containers |
| `src/db/backup.ts` | JSON export and all-or-nothing import |
| `src/App.tsx` | First-run choice, Now screen, backup buttons |
| `scripts/make-icons.py` | Regenerates the app icons |

## Next

Build 1: Today's ONE Thing, quick add, the Parking Lot, tap-menu moves, and the Review screen with its copy-to-paper list.
