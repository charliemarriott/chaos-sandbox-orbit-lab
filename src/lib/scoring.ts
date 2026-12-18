/**
 * Chaos Score
 * -----------
 * A physics-based score that is cheap to compute and hard to spam.
 *
 *   Chaos Score = Destruction + Energy + Chaos + Survival
 *
 * Destruction  Collisions are collected into 0.3 second "bursts". A burst earns
 *              1.2 * sqrt(total impact energy) points (E = 0.5 * reducedMass * relSpeed^2,
 *              summed over the burst, capped at 3000). Because of the square root, a
 *              planet-smashing impact is worth far more than a gentle bump, and
 *              spamming 100 tiny collisions is worth about 10 times one, not 100 times.
 *              Swallowing or shattering a star, neutron star or planet adds a type bonus.
 * Energy       2 * sqrt(biggest single impact) + 0.6 * sqrt(peak system kinetic energy),
 *              both capped. This only ever goes up, so it cannot be farmed.
 * Chaos        Ejected (escaping) bodies, near-misses, chain-reaction milestones and a small
 *              per-second trickle while the system is Chaotic / Falling Apart.
 * Survival     1.5 points per second while 2+ bodies are alive.
 *
 * Combo        Bursts close together fill a meter (x1 to x6). It decays when quiet and
 *              multiplies Destruction and Chaos points (not Energy or Survival).
 */
import type { OrbitEvent } from '../sim/orbitLab';
import type { Body, BodyType } from '../sim/types';

export type ScoreMode = 'round' | 'endless' | 'daily';
export type RunState = 'ready' | 'running' | 'finished';
export type ScoreCategory = 'destruction' | 'energy' | 'chaos' | 'survival';
export type RankName = 'Bronze' | 'Silver' | 'Gold' | 'Cosmic';

export const ROUND_SECONDS = 60;
export const MAX_MULTIPLIER = 6;
export const MAX_BURST_POINTS = 1500;
/**
 * Rate limiter ("token bucket"): base points refill at BUCKET_REFILL per second up to
 * BUCKET_SIZE. Points beyond what the bucket holds are only worth BUCKET_OVERFLOW_RATE.
 * One huge impact is paid in full, but endless cascades are not worth more than steady chaos.
 */
export const BUCKET_SIZE = 1500;
export const BUCKET_REFILL = 40;
export const BUCKET_OVERFLOW_RATE = 0.01;
/** Collisions between bodies the player never touched only count for this fraction. */
export const SPECTATOR_WEIGHT = 0.05;
export const BURST_SECONDS = 0.3;
export const IMPACT_POINT_FACTOR = 0.5;
const MAX_SCORED_EJECTIONS = 30;
const MAX_SCORED_NEAR_MISSES = 40;
const CHAIN_MILESTONES = [3, 6, 10, 15, 25];
/** 1 "Mt" in sim energy units, so a typical planet smash reads as a few Mt. */
export const ENERGY_PER_MT = 50_000;

const ENERGY_CAP_IMPACT = 1_000_000;
const ENERGY_CAP_KE = 10_000_000;

export const TYPE_BONUS: Record<BodyType, number> = {
  asteroid: 40,
  comet: 40,
  moon: 120,
  planet: 400,
  rogue_planet: 400,
  star: 1500,
  neutron_star: 2500,
  black_hole: 3000,
};

export interface Popup {
  id: number;
  x: number;
  y: number;
  text: string;
  points: number;
  mult: number;
  tier: 0 | 1 | 2 | 3;
  category: ScoreCategory;
}

export interface ScoreSnapshot {
  total: number;
  destruction: number;
  energy: number;
  chaos: number;
  survival: number;
  multiplier: number;
  comboFill: number; // 0..1 progress to next multiplier step
  biggestImpact: number;
  collisions: number;
  starsDestroyed: number;
  planetsDestroyed: number;
  swallowed: number;
  supernovas: number;
  ejected: number;
  nearMisses: number;
  bestChain: number;
  peakMultiplier: number;
  elapsed: number;
  timeLeft: number | null;
}

export interface RunSummary extends ScoreSnapshot {
  mode: ScoreMode;
  rank: RankName;
  nextRank: { name: RankName; at: number } | null;
}

export interface TickContext {
  bodies: Body[];
  stability: 'Stable' | 'Chaotic' | 'Falling Apart';
  /** Effective gravitational constant (BASE_G * gravity slider). */
  gravityG: number;
}

export const RANK_THRESHOLDS: Record<ScoreMode, Array<{ name: RankName; at: number }>> = {
  round: [
    { name: 'Bronze', at: 0 },
    { name: 'Silver', at: 8_000 },
    { name: 'Gold', at: 25_000 },
    { name: 'Cosmic', at: 50_000 },
  ],
  daily: [
    { name: 'Bronze', at: 0 },
    { name: 'Silver', at: 8_000 },
    { name: 'Gold', at: 25_000 },
    { name: 'Cosmic', at: 50_000 },
  ],
  endless: [
    { name: 'Bronze', at: 0 },
    { name: 'Silver', at: 25_000 },
    { name: 'Gold', at: 75_000 },
    { name: 'Cosmic', at: 150_000 },
  ],
};

export function rankFor(mode: ScoreMode, score: number): { rank: RankName; next: { name: RankName; at: number } | null } {
  const table = RANK_THRESHOLDS[mode];
  let rank: RankName = 'Bronze';
  let next: { name: RankName; at: number } | null = null;
  for (let i = 0; i < table.length; i++) {
    if (score >= table[i].at) {
      rank = table[i].name;
      next = table[i + 1] ?? null;
    }
  }
  return { rank, next };
}

export function impactPoints(energy: number): number {
  return Math.min(MAX_BURST_POINTS, IMPACT_POINT_FACTOR * Math.sqrt(Math.max(0, energy)));
}

export function energyPoints(biggestImpact: number, peakKE: number): number {
  return (
    2 * Math.sqrt(Math.min(Math.max(0, biggestImpact), ENERGY_CAP_IMPACT)) +
    0.6 * Math.sqrt(Math.min(Math.max(0, peakKE), ENERGY_CAP_KE))
  );
}

export function formatEnergy(energy: number): string {
  const mt = energy / ENERGY_PER_MT;
  if (mt < 1) return `${Math.round(mt * 1000)} kt`;
  if (mt < 1000) return `${mt.toFixed(1)} Mt`;
  return `${(mt / 1000).toFixed(1)} Gt`;
}

export function formatScore(n: number): string {
  return Math.round(n).toLocaleString('en-GB');
}

function tierFor(points: number): 0 | 1 | 2 | 3 {
  if (points < 200) return 0;
  if (points < 1000) return 1;
  if (points < 4000) return 2;
  return 3;
}

export class ChaosScorer {
  public mode: ScoreMode = 'round';
  public state: RunState = 'ready';
  public popups: Popup[] = [];
  /** Set when time-lapse / rewind / undo was used (shown on the summary, not ranked). */
  public assisted = false;

  private elapsed = 0;
  private destruction = 0;
  private chaos = 0;
  private survival = 0;
  private biggestImpact = 0;
  private peakKE = 0;
  private collisions = 0;
  private starsDestroyed = 0;
  private planetsDestroyed = 0;
  private swallowed = 0;
  private supernovas = 0;
  private ejectedIds = new Set<number>();
  private nearMisses = 0;
  private bestChain = 0;
  private peakMultiplier = 1;

  private meter = 0;
  private grace = 0;
  private fatigue = 0;
  private bonusFatigue = 0;
  private bucket = BUCKET_SIZE;
  private disasterFatigue = 0;
  private chainLen = 0;
  private chainMilestone = 0;
  private sinceLastBurst = 99;
  private burst = { energy: 0, bonus: 0, n: 0, x: 0, y: 0, wsum: 0, age: 0, label: 'Impact', bestE: 0 };
  private scanClock = 0;
  private nearCooldown = new Map<number, number>();
  private nextPopupId = 1;

  constructor(mode: ScoreMode = 'round') {
    this.reset(mode);
  }

  public reset(mode: ScoreMode = this.mode): void {
    this.mode = mode;
    this.state = mode === 'endless' ? 'running' : 'ready';
    this.popups = [];
    this.assisted = false;
    this.elapsed = 0;
    this.destruction = 0;
    this.chaos = 0;
    this.survival = 0;
    this.biggestImpact = 0;
    this.peakKE = 0;
    this.collisions = 0;
    this.starsDestroyed = 0;
    this.planetsDestroyed = 0;
    this.swallowed = 0;
    this.supernovas = 0;
    this.ejectedIds.clear();
    this.nearMisses = 0;
    this.bestChain = 0;
    this.peakMultiplier = 1;
    this.meter = 0;
    this.grace = 0;
    this.fatigue = 0;
    this.bonusFatigue = 0;
    this.bucket = BUCKET_SIZE;
    this.disasterFatigue = 0;
    this.chainLen = 0;
    this.chainMilestone = 0;
    this.sinceLastBurst = 99;
    this.burst = { energy: 0, bonus: 0, n: 0, x: 0, y: 0, wsum: 0, age: 0, label: 'Impact', bestE: 0 };
    this.scanClock = 0;
    this.nearCooldown.clear();
  }

  /** Arm a "ready" round. Safe to call repeatedly. */
  public start(): void {
    if (this.state === 'ready') this.state = 'running';
  }

  public finish(): void {
    if (this.state === 'finished') return;
    this.flush();
    this.state = 'finished';
  }

  public get multiplier(): number {
    return Math.min(MAX_MULTIPLIER, 1 + Math.floor(this.meter / 2));
  }

  public get energy(): number {
    return energyPoints(this.biggestImpact, this.peakKE);
  }

  public get total(): number {
    return Math.round(this.destruction + this.energy + this.chaos + this.survival);
  }

  public snapshot(): ScoreSnapshot {
    const mult = this.multiplier;
    return {
      total: this.total,
      destruction: Math.round(this.destruction),
      energy: Math.round(this.energy),
      chaos: Math.round(this.chaos),
      survival: Math.round(this.survival),
      multiplier: mult,
      comboFill: mult >= MAX_MULTIPLIER ? 1 : (this.meter % 2) / 2,
      biggestImpact: this.biggestImpact,
      collisions: this.collisions,
      starsDestroyed: this.starsDestroyed,
      planetsDestroyed: this.planetsDestroyed,
      swallowed: this.swallowed,
      supernovas: this.supernovas,
      ejected: this.ejectedIds.size,
      nearMisses: this.nearMisses,
      bestChain: this.bestChain,
      peakMultiplier: this.peakMultiplier,
      elapsed: this.elapsed,
      timeLeft: this.mode === 'endless' ? null : Math.max(0, ROUND_SECONDS - this.elapsed),
    };
  }

  public summary(): RunSummary {
    const snap = this.snapshot();
    const { rank, next } = rankFor(this.mode, snap.total);
    return { ...snap, mode: this.mode, rank, nextRank: next };
  }

  private pushPopup(x: number, y: number, text: string, points: number, mult: number, category: ScoreCategory): void {
    if (this.popups.length > 24) this.popups.shift();
    this.popups.push({
      id: this.nextPopupId++,
      x,
      y,
      text,
      points: Math.round(points),
      mult,
      tier: tierFor(points),
      category,
    });
  }

  private bumpCombo(weight: number): number {
    const before = this.multiplier;
    this.meter += weight;
    this.grace = 2;
    this.peakMultiplier = Math.max(this.peakMultiplier, this.multiplier);
    return before;
  }

  /** Feed a simulation collision event. Points are paid out when the burst flushes. */
  public addCollision(ev: OrbitEvent): void {
    if (this.state !== 'running') return;
    if (ev.kind === 'explode' && ev.victimType !== 'black_hole') return;
    const weight = ev.player === false ? SPECTATOR_WEIGHT : 1;
    const energy = Math.max(0, ev.energy ?? 0) * weight;

    let bonus = 0;
    if (ev.kind === 'blackhole') {
      bonus += 60 + 4 * Math.sqrt(ev.mass ?? 0);
      if (ev.victimType) bonus += TYPE_BONUS[ev.victimType];
      this.swallowed++;
    } else if (ev.kind === 'shatter') {
      const a = ev.victimType ? TYPE_BONUS[ev.victimType] : 0;
      const b = ev.otherType ? TYPE_BONUS[ev.otherType] : 0;
      bonus += 200 + 0.5 * Math.max(a, b);
    } else if (ev.kind === 'explode') {
      bonus += 400; // evaporating black hole
    }

    const destroyed: Array<BodyType | undefined> =
      ev.kind === 'blackhole' ? [ev.victimType] : ev.kind === 'shatter' ? [ev.victimType, ev.otherType] : [];
    for (const type of destroyed) {
      if (type === 'star' || type === 'neutron_star') this.starsDestroyed++;
      else if (type === 'planet' || type === 'rogue_planet') this.planetsDestroyed++;
    }

    if (bonus > 0) {
      bonus = (bonus * weight) / (1 + 0.4 * this.bonusFatigue);
      this.bonusFatigue += 1;
    }

    const posWeight = Math.sqrt(energy) + 1;
    const burst = this.burst;
    burst.energy += ev.kind === 'bounce' ? energy * 0.5 : energy;
    burst.bonus += bonus;
    burst.n++;
    burst.x += ev.x * posWeight;
    burst.y += ev.y * posWeight;
    burst.wsum += posWeight;
    if (energy >= burst.bestE) {
      burst.bestE = energy;
      burst.label =
        ev.kind === 'blackhole' ? 'Swallowed' : ev.kind === 'shatter' ? 'Shattered' : ev.kind === 'merge' ? 'Merge' : ev.kind === 'bounce' ? 'Bounce' : 'Flash';
    }

    this.collisions++;
    this.biggestImpact = Math.max(this.biggestImpact, energy);
  }

  /** Pay out the current burst of collisions. */
  public flush(): number {
    const burst = this.burst;
    if (burst.n === 0) return 0;

    this.chainLen = this.sinceLastBurst <= 2.5 ? this.chainLen + 1 : 1;
    if (this.chainLen === 1) this.chainMilestone = 0;
    this.sinceLastBurst = 0;
    this.bestChain = Math.max(this.bestChain, this.chainLen);

    const mult = this.multiplier;
    this.bumpCombo(Math.min(2, Math.sqrt(burst.energy) / 400));

    const raw = impactPoints(burst.energy) + burst.bonus;
    const fromBucket = Math.min(raw, this.bucket);
    this.bucket -= fromBucket;
    const paid = fromBucket + (raw - fromBucket) * BUCKET_OVERFLOW_RATE;
    const pts = paid * mult;
    this.destruction += pts;
    const x = burst.x / burst.wsum;
    const y = burst.y / burst.wsum;
    if (pts >= 12) this.pushPopup(x, y, burst.label, pts, mult, 'destruction');

    // Chain reaction milestones are paid once each, so they cannot be farmed.
    const next = CHAIN_MILESTONES[this.chainMilestone];
    if (next !== undefined && this.chainLen >= next) {
      const chainPts = 40 * (this.chainMilestone + 1) * mult;
      this.chainMilestone++;
      this.chaos += chainPts;
      this.pushPopup(x, y - 18, `Chain x${this.chainLen}`, chainPts, mult, 'chaos');
    }

    this.burst = { energy: 0, bonus: 0, n: 0, x: 0, y: 0, wsum: 0, age: 0, label: 'Impact', bestE: 0 };
    return pts;
  }

  /** Flat bonuses from player-triggered disasters (supernova, black hole spawn...). */
  public addDisaster(label: string, base: number, x: number, y: number, opts: { supernova?: boolean; starKilled?: boolean } = {}): number {
    if (this.state !== 'running') return 0;
    const factor = 1 / (1 + 0.5 * this.disasterFatigue);
    this.disasterFatigue += 1;
    const mult = this.multiplier;
    this.bumpCombo(2);
    const pts = base * factor * mult;
    this.destruction += pts;
    if (opts.supernova) this.supernovas++;
    if (opts.starKilled) this.starsDestroyed++;
    if (pts >= 12) this.pushPopup(x, y, label, pts, mult, 'destruction');
    return pts;
  }

  /** Advance the scorer by `dt` real seconds of unpaused play. */
  public tick(dt: number, ctx: TickContext): void {
    if (this.state !== 'running' || dt <= 0) return;
    const step = Math.min(dt, 0.1);

    this.elapsed += step;
    this.sinceLastBurst += step;
    if (this.burst.n > 0) {
      this.burst.age += step;
      if (this.burst.age >= BURST_SECONDS) this.flush();
    }
    this.fatigue = Math.max(0, this.fatigue - 0.6 * step);
    this.bonusFatigue = Math.max(0, this.bonusFatigue - 0.2 * step);
    this.bucket = Math.min(BUCKET_SIZE, this.bucket + BUCKET_REFILL * step);
    this.disasterFatigue = Math.max(0, this.disasterFatigue - 0.1 * step);
    if (this.grace > 0) this.grace -= step;
    else this.meter = Math.max(0, this.meter - 1.0 * step);

    const bodies = ctx.bodies;
    if (bodies.length >= 2) this.survival += 1.5 * step;
    if (ctx.stability === 'Chaotic') this.chaos += 3 * step;
    else if (ctx.stability === 'Falling Apart') this.chaos += 8 * step;

    this.scanClock += step;
    if (this.scanClock >= 0.2) {
      this.scanClock = 0;
      this.scan(ctx);
    }

    if (this.mode !== 'endless' && this.elapsed >= ROUND_SECONDS) {
      this.flush();
      this.elapsed = ROUND_SECONDS;
      this.state = 'finished';
    }
  }

  private scan(ctx: TickContext): void {
    const bodies = ctx.bodies;
    const n = bodies.length;
    if (n === 0) return;

    // Peak kinetic energy + centre of mass / momentum for ejection checks.
    let ke = 0;
    let totalM = 0;
    let cx = 0;
    let cy = 0;
    let px = 0;
    let py = 0;
    for (let i = 0; i < n; i++) {
      const b = bodies[i];
      if (!b.frozen) ke += 0.5 * b.mass * (b.vx * b.vx + b.vy * b.vy);
      totalM += b.mass;
      cx += b.mass * b.x;
      cy += b.mass * b.y;
      px += b.mass * b.vx;
      py += b.mass * b.vy;
    }
    this.peakKE = Math.max(this.peakKE, ke);
    const mult = this.multiplier;

    // Ejections: bodies that are far away, moving outward and above escape velocity.
    if (n >= 3) {
      for (let i = 0; i < n; i++) {
        const b = bodies[i];
        if (b.frozen || !b.player || this.ejectedIds.has(b.id) || this.ejectedIds.size >= MAX_SCORED_EJECTIONS) continue;
        const M = totalM - b.mass;
        if (M <= 0) continue;
        const ox = (cx - b.mass * b.x) / M;
        const oy = (cy - b.mass * b.y) / M;
        const dx = b.x - ox;
        const dy = b.y - oy;
        const d = Math.hypot(dx, dy);
        if (d < 420) continue;
        const rvx = b.vx - (px - b.mass * b.vx) / M;
        const rvy = b.vy - (py - b.mass * b.vy) / M;
        if (rvx * dx + rvy * dy <= 0) continue;
        const v2 = rvx * rvx + rvy * rvy;
        if (v2 > (2 * ctx.gravityG * M) / d) {
          this.ejectedIds.add(b.id);
          const pts = (50 / (1 + 0.12 * this.fatigue)) * mult;
          this.chaos += pts;
          this.fatigue += 0.5;
          this.bumpCombo(0.5);
          this.pushPopup(b.x, b.y, 'Ejected', pts, mult, 'chaos');
        }
      }
    }

    // Near misses: close, fast fly-bys that do not collide.
    if (n <= 160) {
      for (let i = 0; i < n; i++) {
        const a = bodies[i];
        for (let j = i + 1; j < n; j++) {
          const b = bodies[j];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const touch = a.radius + b.radius;
          const d2 = dx * dx + dy * dy;
          if (d2 <= touch * touch || d2 > (touch + 16) * (touch + 16)) continue;
          const rvx = b.vx - a.vx;
          const rvy = b.vy - a.vy;
          if (rvx * rvx + rvy * rvy < 2500) continue;
          const key = Math.min(a.id, b.id) * 1_000_003 + Math.max(a.id, b.id);
          if (!(a.player || b.player)) continue;
          if (this.nearCooldown.has(key) || this.nearMisses >= MAX_SCORED_NEAR_MISSES) continue;
          this.nearCooldown.set(key, this.elapsed + 4);
          this.nearMisses++;
          const factor = 1 / (1 + 0.12 * this.fatigue);
          const pts = 10 * factor * mult;
          this.chaos += pts;
          this.fatigue += 0.5;
          this.bumpCombo(0.25);
          this.pushPopup((a.x + b.x) / 2, (a.y + b.y) / 2, 'Near miss', pts, mult, 'chaos');
        }
      }
    }
    if (this.nearCooldown.size > 400) {
      for (const [k, until] of this.nearCooldown) if (until < this.elapsed) this.nearCooldown.delete(k);
    }
  }

  /** Remove and return queued popups. */
  public drainPopups(): Popup[] {
    const out = this.popups;
    this.popups = [];
    return out;
  }
}
