import type { Body, Vec2 } from './types';

export const RADIUS_CONSTANT = 2.6;
export const SOFTENING = 8;
export const BASE_G = 400;

let nextBodyId = 1;

export function allocateBodyId(): number {
  return nextBodyId++;
}

export function radiusFromMass(mass: number, c: number = RADIUS_CONSTANT): number {
  return c * Math.cbrt(Math.max(mass, 0.01));
}

export function colorFromMass(mass: number): string {
  if (mass >= 800) return '#fbbf24'; // amber star
  if (mass >= 200) return '#f97316'; // orange giant
  if (mass >= 40) return '#38bdf8';  // cyan ice/gas giant
  if (mass >= 8) return '#818cf8';   // indigo planet
  return '#a7f3d0';                  // mint moon/asteroid
}

export function createBody(params: {
  x: number;
  y: number;
  vx?: number;
  vy?: number;
  mass: number;
  radius?: number;
  color?: string;
}): Body {
  return {
    id: allocateBodyId(),
    x: params.x,
    y: params.y,
    vx: params.vx ?? 0,
    vy: params.vy ?? 0,
    ax: 0,
    ay: 0,
    mass: params.mass,
    radius: params.radius ?? radiusFromMass(params.mass),
    color: params.color ?? colorFromMass(params.mass),
    trail: [],
  };
}

interface SimParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  ax: number;
  ay: number;
  mass: number;
}

function computeAccelerations(
  particles: SimParticle[],
  effectiveG: number,
  softeningSq: number
): void {
  const n = particles.length;
  for (let i = 0; i < n; i++) {
    particles[i].ax = 0;
    particles[i].ay = 0;
  }

  for (let i = 0; i < n; i++) {
    const a = particles[i];
    for (let j = i + 1; j < n; j++) {
      const b = particles[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const distSq = dx * dx + dy * dy + softeningSq;
      const invDist = 1 / Math.sqrt(distSq);
      const invDist3 = invDist * invDist * invDist;
      const factor = effectiveG * invDist3;

      a.ax += factor * b.mass * dx;
      a.ay += factor * b.mass * dy;
      b.ax -= factor * a.mass * dx;
      b.ay -= factor * a.mass * dy;
    }
  }
}

export function mergeTwoBodies(a: Body, b: Body): Body {
  const totalMass = a.mass + b.mass;
  const vx = (a.mass * a.vx + b.mass * b.vx) / totalMass;
  const vy = (a.mass * a.vy + b.mass * b.vy) / totalMass;
  const x = (a.mass * a.x + b.mass * b.x) / totalMass;
  const y = (a.mass * a.y + b.mass * b.y) / totalMass;
  const dominant = a.mass >= b.mass ? a : b;

  return {
    id: dominant.id,
    x,
    y,
    vx,
    vy,
    ax: 0,
    ay: 0,
    mass: totalMass,
    radius: radiusFromMass(totalMass),
    color: dominant.color,
    trail: dominant.trail.slice(),
  };
}

export function resolveCollisions(bodies: Body[]): Body[] {
  if (bodies.length < 2) return bodies;

  let current = bodies.slice();
  let mergedAny = true;

  while (mergedAny) {
    mergedAny = false;
    const removed = new Set<number>();
    const next: Body[] = [];

    for (let i = 0; i < current.length; i++) {
      if (removed.has(i)) continue;
      let acc = current[i];

      for (let j = i + 1; j < current.length; j++) {
        if (removed.has(j)) continue;
        const other = current[j];
        const dx = other.x - acc.x;
        const dy = other.y - acc.y;
        const minDist = acc.radius + other.radius;
        if (dx * dx + dy * dy < minDist * minDist) {
          acc = mergeTwoBodies(acc, other);
          removed.add(j);
          mergedAny = true;
        }
      }

      next.push(acc);
    }

    current = next;
  }

  return current;
}

export function stepNBody(
  bodies: Body[],
  dt: number,
  gravity: number,
  trailLength: number
): Body[] {
  if (bodies.length === 0 || dt <= 0) return bodies;

  const effectiveG = BASE_G * gravity;
  const softeningSq = SOFTENING * SOFTENING;
  const subSteps = 2;
  const subDt = dt / subSteps;

  let current = bodies;

  for (let s = 0; s < subSteps; s++) {
    computeAccelerations(current, effectiveG, softeningSq);

    for (let i = 0; i < current.length; i++) {
      const b = current[i];
      b.x += b.vx * subDt + 0.5 * b.ax * subDt * subDt;
      b.y += b.vy * subDt + 0.5 * b.ay * subDt * subDt;
    }

    const prevAx = current.map((b) => b.ax);
    const prevAy = current.map((b) => b.ay);

    computeAccelerations(current, effectiveG, softeningSq);

    for (let i = 0; i < current.length; i++) {
      const b = current[i];
      b.vx += 0.5 * (prevAx[i] + b.ax) * subDt;
      b.vy += 0.5 * (prevAy[i] + b.ay) * subDt;
    }

    current = resolveCollisions(current);
  }

  if (trailLength > 0) {
    for (let i = 0; i < current.length; i++) {
      const b = current[i];
      const speed = Math.hypot(b.vx, b.vy);
      b.trail.push({ x: b.x, y: b.y, speed });
      if (b.trail.length > trailLength) {
        b.trail.splice(0, b.trail.length - trailLength);
      }
    }
  } else {
    for (let i = 0; i < current.length; i++) {
      if (current[i].trail.length > 0) current[i].trail.length = 0;
    }
  }

  return current;
}

export function predictTrajectory(
  existingBodies: Body[],
  candidate: { x: number; y: number; vx: number; vy: number; mass: number },
  steps: number,
  dt: number,
  gravity: number
): Vec2[] {
  const effectiveG = BASE_G * gravity;
  const softeningSq = SOFTENING * SOFTENING;

  const particles: SimParticle[] = existingBodies.map((b) => ({
    x: b.x,
    y: b.y,
    vx: b.vx,
    vy: b.vy,
    ax: 0,
    ay: 0,
    mass: b.mass,
  }));

  const target: SimParticle = {
    x: candidate.x,
    y: candidate.y,
    vx: candidate.vx,
    vy: candidate.vy,
    ax: 0,
    ay: 0,
    mass: candidate.mass,
  };
  particles.push(target);

  const path: Vec2[] = [];
  computeAccelerations(particles, effectiveG, softeningSq);

  for (let step = 0; step < steps; step++) {
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      p.x += p.vx * dt + 0.5 * p.ax * dt * dt;
      p.y += p.vy * dt + 0.5 * p.ay * dt * dt;
    }

    const prevAx = particles.map((p) => p.ax);
    const prevAy = particles.map((p) => p.ay);
    computeAccelerations(particles, effectiveG, softeningSq);

    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      p.vx += 0.5 * (prevAx[i] + p.ax) * dt;
      p.vy += 0.5 * (prevAy[i] + p.ay) * dt;
    }

    path.push({ x: target.x, y: target.y });
  }

  return path;
}
