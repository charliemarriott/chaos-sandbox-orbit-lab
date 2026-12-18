import { describe, expect, it } from 'vitest';
import {
  BUCKET_SIZE,
  ChaosScorer,
  MAX_BURST_POINTS,
  ROUND_SECONDS,
  SPECTATOR_WEIGHT,
  formatEnergy,
  impactPoints,
  rankFor,
} from '../scoring';
import type { OrbitEvent } from '../../sim/orbitLab';
import { createDailyUniverse, dailyKey } from '../../sim/daily';
import { createTypedBody } from '../../sim/orbitLab';

const idle = { bodies: [], stability: 'Stable' as const, gravityG: 400 };

function collision(energy: number, player = true): OrbitEvent {
  return { kind: 'merge', x: 0, y: 0, text: 'merge', energy, mass: 10, player };
}

function runFor(scorer: ChaosScorer, seconds: number): void {
  for (let t = 0; t < seconds; t += 0.05) scorer.tick(0.05, idle);
}

describe('Chaos Score lifecycle', () => {
  it('stays ready and ignores collisions until started', () => {
    const s = new ChaosScorer('round');
    expect(s.state).toBe('ready');
    s.addCollision(collision(1e6));
    runFor(s, 2);
    expect(s.total).toBe(0);
    s.start();
    expect(s.state).toBe('running');
  });

  it('finishes a round after 60 seconds of active time and banks the last burst', () => {
    const s = new ChaosScorer('round');
    s.start();
    s.addCollision(collision(50_000));
    runFor(s, ROUND_SECONDS + 1);
    expect(s.state).toBe('finished');
    expect(s.snapshot().elapsed).toBeCloseTo(ROUND_SECONDS, 5);
    expect(s.total).toBeGreaterThan(0);
  });

  it('endless runs start immediately and never time out', () => {
    const s = new ChaosScorer('endless');
    expect(s.state).toBe('running');
    runFor(s, ROUND_SECONDS * 2);
    expect(s.state).toBe('running');
  });
});

describe('Chaos Score fairness', () => {
  it('pays one huge impact far more than many tiny ones', () => {
    const big = new ChaosScorer('round');
    big.start();
    big.addCollision(collision(1_000_000));
    big.flush();

    const spam = new ChaosScorer('round');
    spam.start();
    for (let i = 0; i < 100; i++) {
      spam.addCollision(collision(100));
      spam.tick(0.35, idle);
    }
    spam.flush();

    expect(big.snapshot().destruction).toBeGreaterThan(spam.snapshot().destruction);
  });

  it('pays collisions between untouched bodies under a third of player-caused ones', () => {
    expect(SPECTATOR_WEIGHT).toBeLessThanOrEqual(0.05);
    const you = new ChaosScorer('round');
    you.start();
    you.addCollision(collision(200_000, true));
    you.flush();

    const watcher = new ChaosScorer('round');
    watcher.start();
    watcher.addCollision(collision(200_000, false));
    watcher.flush();

    expect(watcher.snapshot().destruction).toBeLessThan(you.snapshot().destruction * 0.3);
  });

  it('caps what a single burst can pay', () => {
    expect(impactPoints(1e12)).toBeLessThanOrEqual(MAX_BURST_POINTS);
    const s = new ChaosScorer('round');
    s.start();
    s.addCollision(collision(1e12));
    s.flush();
    expect(s.snapshot().destruction).toBeLessThanOrEqual(MAX_BURST_POINTS + 1);
  });

  it('rate limits sustained farming through the token bucket', () => {
    const s = new ChaosScorer('round');
    s.start();
    // 30 seconds of the biggest allowed burst every 0.4 seconds.
    for (let t = 0; t < 30; t += 0.4) {
      s.addCollision(collision(1e9));
      s.tick(0.4, idle);
    }
    s.flush();
    const unlimited = (30 / 0.4) * MAX_BURST_POINTS;
    expect(s.snapshot().destruction).toBeLessThan(unlimited * 0.2);
    expect(BUCKET_SIZE).toBeGreaterThan(0);
  });

  it('formats impact energy in megatons', () => {
    expect(formatEnergy(50_000)).toContain('Mt');
  });
});

describe('Ranks', () => {
  it('assigns ranks by mode thresholds', () => {
    expect(rankFor('round', 0).rank).toBe('Bronze');
    expect(rankFor('round', 8_000).rank).toBe('Silver');
    expect(rankFor('round', 25_000).rank).toBe('Gold');
    expect(rankFor('round', 50_000).rank).toBe('Cosmic');
    expect(rankFor('endless', 50_000).rank).toBe('Silver');
    expect(rankFor('endless', 150_000).rank).toBe('Cosmic');
    expect(rankFor('round', 50_000).next).toBeNull();
  });
});

describe('Daily challenge', () => {
  it('builds an identical universe for the same date key', () => {
    const a = createDailyUniverse('2026-12-19');
    const b = createDailyUniverse('2026-12-19');
    const shape = (list: typeof a) => list.map((x) => [x.x, x.y, x.vx, x.vy, x.mass, x.bodyType]);
    expect(shape(a)).toEqual(shape(b));
    expect(a.length).toBeGreaterThan(3);
  });

  it('builds a different universe on a different day', () => {
    const a = createDailyUniverse('2026-12-19').map((x) => x.x);
    const b = createDailyUniverse('2026-12-20').map((x) => x.x);
    expect(a).not.toEqual(b);
  });

  it('uses a UTC date key', () => {
    expect(dailyKey(new Date('2026-12-19T23:30:00Z'))).toBe('2026-12-19');
    expect(dailyKey(new Date('2026-12-20T00:30:00Z'))).toBe('2026-12-20');
  });

  it('never marks seeded bodies as player-touched', () => {
    expect(createDailyUniverse('2026-12-19').every((b) => !b.player)).toBe(true);
    expect(createTypedBody({ x: 0, y: 0, player: true }).player).toBe(true);
  });
});
