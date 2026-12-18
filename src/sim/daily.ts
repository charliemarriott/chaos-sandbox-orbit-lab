import { createTypedBody } from './orbitLab';
import { circularOrbitSpeed, zeroSystemMomentum } from './presets';
import type { Body, BodyType } from './types';

/** Fixed arena for the daily challenge so every screen plays on the same field. */
export const DAILY_ARENA = { halfW: 560, halfH: 340 };

/** UTC date key, e.g. "2026-12-19". Everyone in the world gets the same key on the same day. */
export function dailyKey(date: Date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

function hashString(str: string): number {
  let h = 1779033703 ^ str.length;
  for (let i = 0; i < str.length; i++) {
    h = Math.imul(h ^ str.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  h = Math.imul(h ^ (h >>> 16), 2246822507);
  h = Math.imul(h ^ (h >>> 13), 3266489909);
  return (h ^ (h >>> 16)) >>> 0;
}

export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Deterministic starting universe for a given day. */
export function createDailyUniverse(key: string): Body[] {
  const rand = seededRandom(hashString(`orbit-chaos-lab:${key}`));
  const bodies: Body[] = [];
  const starCount = 1 + Math.floor(rand() * 2);

  for (let s = 0; s < starCount; s++) {
    const angle = (s / starCount) * Math.PI * 2 + rand() * 0.6;
    const dist = starCount === 1 ? 0 : 70;
    bodies.push(
      createTypedBody({
        x: Math.cos(angle) * dist,
        y: Math.sin(angle) * dist,
        vx: starCount === 1 ? 0 : -Math.sin(angle) * 72,
        vy: starCount === 1 ? 0 : Math.cos(angle) * 72,
        mass: 700 + rand() * 500,
        bodyType: rand() < 0.2 ? 'black_hole' : 'star',
        z: 0,
      })
    );
  }

  const orbiterCount = 12 + Math.floor(rand() * 7);
  const types: BodyType[] = ['planet', 'moon', 'asteroid', 'comet', 'rogue_planet'];
  for (let i = 0; i < orbiterCount; i++) {
    const angle = rand() * Math.PI * 2;
    const dist = 95 + rand() * 230;
    const speed = circularOrbitSpeed(900 * starCount, dist) * (0.75 + rand() * 0.45);
    bodies.push(
      createTypedBody({
        x: Math.cos(angle) * dist,
        y: Math.sin(angle) * dist,
        vx: -Math.sin(angle) * speed,
        vy: Math.cos(angle) * speed,
        bodyType: types[Math.floor(rand() * types.length)],
        z: 0,
      })
    );
  }
  return zeroSystemMomentum(bodies);
}
