# Chaos Sandbox Orbit Lab

An interactive 60fps space gravity and chaos simulator built with **Vite**, **TypeScript**, **Tailwind CSS**, and **HTML5 Canvas** (zero external physics libraries).

## Features
- **N-Body Gravity & Double Pendulum RK4**: Drag-to-slingshot spawning with live predicted orbital path, Velocity Verlet integration, softening, and momentum-conserving merges, bounces, and shatters.
- **Celestial Objects & Presets**: Stars, Planets, Moons, Comets, Asteroids, Neutron Stars, and Black Holes (with accretion disks & lensing). Presets include Solar System, Binary Star, Three-Body Chaos, Galaxy Collision, Figure-8 Orbit, Black Hole Feeding Frenzy, and Randomize Universe.
- **Chaos Tools & Inspector**: Big red **Cause Chaos** button, Supernova, Rogue Star, Planet-Killer Asteroid, Solar Flare, Gravity Pulse/Repulsor/Wells, Grab & Throw, plus click-to-inspect object stats and follow-camera.
- **Themes, Audio & Sharing**: Deep Space, Neon Synthwave, Retro Terminal, Minimal Dark; procedural Web Audio SFX + mute; localStorage save/load, PNG screenshot, video recording, and shareable links.
- **Chaos Score**: a comparable score for every run (see below), with a live combo multiplier, floating score popups, Bronze / Silver / Gold / Cosmic ranks, an end-of-run summary, local leaderboards, shareable score images, and "beat my score" challenge links.
- **Daily Challenge**: everyone gets the same seeded universe each UTC day, with fixed gravity and speed, so scores are directly comparable.

## Chaos Score

Modes: **60s round** (60 seconds of unpaused play), **Endless** (no timer, press End to bank it), and **Daily**. A round is armed by your first action (launching a body, using a tool, a disaster) or by the Start button. Enter starts or restarts, E ends a run, L opens the leaderboard.

The score is the sum of four categories:

| Category | How it is earned |
| --- | --- |
| Destruction | Collisions you cause. Collisions inside the same 0.3 s burst are pooled and pay `0.5 * sqrt(total impact energy)` (max 1,500 per burst), plus bonuses for destroying planets, stars, neutron stars and black holes. Multiplied by the combo. |
| Energy | `2 * sqrt(biggest single impact) + 0.6 * sqrt(peak kinetic energy)`. Impact energy is shown in kilotons / megatons (1 Mt = 50,000 sim units). |
| Chaos | Ejections (50 each, max 30), near misses (10 each, max 40), one-off chain-reaction milestones at chain length 3, 6, 10, 15 and 25, and a trickle while the system is Chaotic or Falling Apart. Multiplied by the combo. |
| Survival | 1.5 per second while at least two bodies are alive. |

The combo multiplier runs from x1 to x6, rises with big impacts and decays after 2 seconds of quiet.

Anti-farming rules: pay-outs go through a rate limiter (a token bucket that refills at 40 points per second, with overflow paying 1 percent), so one huge bang beats a hundred pebbles. Collisions between bodies you never touched pay a small fraction. Scoring pauses while paused, rewinding, in time-lapse or above 2x speed. Undo, redo and rewind are blocked in rounds and make an endless run "assisted" (not ranked). Rank thresholds are 8,000 / 25,000 / 50,000 for round and daily, and 25,000 / 75,000 / 150,000 for endless.

Scores are stored in your browser (`localStorage`). Because the game runs entirely client-side, a global leaderboard can only check that scores are in a sane range, not that they were earned honestly.

### Optional global leaderboard

If you already use Supabase for cloud sharing (`VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`), run the `scores` section of `supabase/schema.sql` in the Supabase SQL editor. Rounds and daily runs then show a "Submit to global leaderboard" button and a Global tab. Without the table the button simply reports an error; local leaderboards are unaffected.

## Run Locally

```bash
npm install
npm run dev
```

Build for production:

```bash
npm run build
```
