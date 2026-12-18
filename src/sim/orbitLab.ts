import type { BoundaryMode } from '../lib/settings';
import {
  BASE_G,
  RADIUS_CONSTANT,
  SOFTENING,
  allocateBodyId,
  createBody,
  mergeTwoBodies,
  radiusFromMass,
} from './nbody';
import type { Body, BodyType, GravityZone, SimParticle } from './types';

export interface BodyTypeSpec {
  type: BodyType;
  label: string;
  icon: string;
  defaultMass: number;
  color: string;
  baseTemp: number;
}

export const BODY_CATALOG: Record<BodyType, BodyTypeSpec> = {
  asteroid: { type: 'asteroid', label: 'Asteroid', icon: '🪨', defaultMass: 1.5, color: '#94a3b8', baseTemp: 180 },
  moon: { type: 'moon', label: 'Moon', icon: '🌙', defaultMass: 4, color: '#cbd5e1', baseTemp: 220 },
  comet: { type: 'comet', label: 'Comet', icon: '☄️', defaultMass: 2.5, color: '#67e8f9', baseTemp: 110 },
  planet: { type: 'planet', label: 'Planet', icon: '🪐', defaultMass: 18, color: '#38bdf8', baseTemp: 290 },
  rogue_planet: { type: 'rogue_planet', label: 'Rogue', icon: '🟣', defaultMass: 32, color: '#a855f7', baseTemp: 150 },
  star: { type: 'star', label: 'Star', icon: '☀️', defaultMass: 900, color: '#fbbf24', baseTemp: 5800 },
  neutron_star: { type: 'neutron_star', label: 'Neutron', icon: '💠', defaultMass: 1350, color: '#e0f2fe', baseTemp: 16000 },
  black_hole: { type: 'black_hole', label: 'Black Hole', icon: '🕳️', defaultMass: 2400, color: '#020617', baseTemp: 10 },
};

export function createTypedBody(params: {
  x: number;
  y: number;
  vx?: number;
  vy?: number;
  mass?: number;
  bodyType?: BodyType;
  color?: string;
  name?: string;
  z?: number;
  player?: boolean;
}): Body {
  const type = params.bodyType ?? 'planet';
  const spec = BODY_CATALOG[type];
  const mass = params.mass ?? spec.defaultMass;
  let radius = radiusFromMass(mass);
  if (type === 'neutron_star') {
    radius = Math.max(5.5, radius * 0.48);
  } else if (type === 'black_hole') {
    radius = Math.max(12, radius * 0.72);
  }

  const body = createBody({
    x: params.x,
    y: params.y,
    vx: params.vx ?? 0,
    vy: params.vy ?? 0,
    mass,
    radius,
    color: params.color ?? spec.color,
  });

  body.bodyType = type;
  body.temperature = spec.baseTemp;
  body.z = params.z ?? (Math.random() - 0.5) * 40;
  body.vz = 0;
  body.frozen = false;
  body.name = params.name ?? `${spec.label} #${body.id}`;
  if (params.player) body.player = true;
  return body;
}

export interface OrbitEvent {
  kind: 'merge' | 'shatter' | 'blackhole' | 'explode' | 'bounce';
  x: number;
  y: number;
  text: string;
  /** Impact energy released: 0.5 * reducedMass * relativeSpeed^2 (sim units). */
  energy?: number;
  /** Mass involved (victim mass for black-hole feeds). */
  mass?: number;
  /** Type of the body that was destroyed / swallowed, if any. */
  victimType?: BodyType;
  /** Type of the other body in the collision, if any. */
  otherType?: BodyType;
  /** True if the player caused / touched at least one of the bodies involved. */
  player?: boolean;
}

export interface OrbitStepResult {
  bodies: Body[];
  events: OrbitEvent[];
  shake: number;
}

let nextZoneId = 1;
export function createGravityZone(
  x: number,
  y: number,
  reverse: boolean,
  radius = 160,
  strength = 42000,
  life?: number
): GravityZone {
  return {
    id: nextZoneId++,
    x,
    y,
    radius,
    strength,
    reverse,
    life,
  };
}

export function spawnParticles(
  particles: SimParticle[],
  x: number,
  y: number,
  count: number,
  color: string,
  speedRange = 180,
  maxParticles = 400
): void {
  for (let i = 0; i < count; i++) {
    if (particles.length >= maxParticles) {
      particles.shift();
    }
    const angle = Math.random() * Math.PI * 2;
    const speed = (0.2 + Math.random() * 0.8) * speedRange;
    const maxLife = 0.35 + Math.random() * 0.65;
    particles.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      life: maxLife,
      maxLife,
      color,
      size: 1.5 + Math.random() * 2.5,
    });
  }
}

export function applyBoundaries(
  bodies: Body[],
  halfW: number,
  halfH: number,
  mode: BoundaryMode
): void {
  if (mode === 'open') return;

  const padX = Math.max(180, halfW);
  const padY = Math.max(140, halfH);

  for (const b of bodies) {
    if (b.frozen) continue;
    const r = b.radius;

    if (mode === 'bounce') {
      if (b.x - r < -padX) {
        b.x = -padX + r;
        b.vx = Math.abs(b.vx) * 0.96;
      } else if (b.x + r > padX) {
        b.x = padX - r;
        b.vx = -Math.abs(b.vx) * 0.96;
      }

      if (b.y - r < -padY) {
        b.y = -padY + r;
        b.vy = Math.abs(b.vy) * 0.96;
      } else if (b.y + r > padY) {
        b.y = padY - r;
        b.vy = -Math.abs(b.vy) * 0.96;
      }
    } else if (mode === 'wrap') {
      let wrapped = false;
      if (b.x < -padX) {
        b.x = padX;
        wrapped = true;
      } else if (b.x > padX) {
        b.x = -padX;
        wrapped = true;
      }
      if (b.y < -padY) {
        b.y = padY;
        wrapped = true;
      } else if (b.y > padY) {
        b.y = -padY;
        wrapped = true;
      }
      if (wrapped) {
        b.trail.length = 0;
      }
    }
  }
}

function computeOrbitAccelerations(
  bodies: Body[],
  zones: GravityZone[],
  effectiveG: number,
  chaosLevel: number
): void {
  const n = bodies.length;
  const softeningSq = SOFTENING * SOFTENING;

  for (let i = 0; i < n; i++) {
    bodies[i].ax = 0;
    bodies[i].ay = 0;
  }

  for (let i = 0; i < n; i++) {
    const a = bodies[i];
    for (let j = i + 1; j < n; j++) {
      const b = bodies[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const distSq = dx * dx + dy * dy + softeningSq;
      const invDist = 1 / Math.sqrt(distSq);
      const invDist3 = invDist * invDist * invDist;
      const jitter = chaosLevel > 0 ? 1 + (Math.random() - 0.5) * chaosLevel * 0.55 : 1;
      const factor = effectiveG * invDist3 * jitter;

      if (!a.frozen) {
        a.ax += factor * b.mass * dx;
        a.ay += factor * b.mass * dy;
      }
      if (!b.frozen) {
        b.ax -= factor * a.mass * dx;
        b.ay -= factor * a.mass * dy;
      }
    }
  }

  if (zones.length > 0) {
    for (let i = 0; i < n; i++) {
      const b = bodies[i];
      if (b.frozen) continue;
      for (let z = 0; z < zones.length; z++) {
        const zone = zones[z];
        const dx = zone.x - b.x;
        const dy = zone.y - b.y;
        const dSq = dx * dx + dy * dy + 250;
        const d = Math.sqrt(dSq);
        if (d < zone.radius) {
          const falloff = 1 - d / zone.radius;
          const dir = zone.reverse ? -1 : 1;
          const accel = (dir * zone.strength * falloff) / d;
          b.ax += accel * dx;
          b.ay += accel * dy;
        }
      }
    }
  }
}

export function stepOrbitSimulation(params: {
  bodies: Body[];
  zones: GravityZone[];
  particles: SimParticle[];
  dt: number;
  gravity: number;
  trailLength: number;
  chaosLevel: number;
  boundaryMode: BoundaryMode;
  halfW: number;
  halfH: number;
  maxBodies: number;
  maxParticles: number;
  hawkingEvaporation: boolean;
}): OrbitStepResult {
  const {
    zones,
    particles,
    dt,
    gravity,
    trailLength,
    chaosLevel,
    boundaryMode,
    halfW,
    halfH,
    maxBodies,
    maxParticles,
    hawkingEvaporation,
  } = params;

  let current = params.bodies;
  const events: OrbitEvent[] = [];
  let shake = 0;

  // Update transient zones & particles
  for (let i = zones.length - 1; i >= 0; i--) {
    const z = zones[i];
    if (z.life !== undefined) {
      z.life -= dt;
      if (z.life <= 0) zones.splice(i, 1);
    }
  }
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= 0.985;
    p.vy *= 0.985;
    p.life -= dt;
    if (p.life <= 0) particles.splice(i, 1);
  }

  if (current.length === 0 || dt <= 0) {
    return { bodies: current, events, shake };
  }

  // Chaos level occasional rogue object injection
  if (chaosLevel > 0.15 && current.length < maxBodies - 2 && Math.random() < chaosLevel * dt * 0.45) {
    const edge = Math.floor(Math.random() * 4);
    const x = edge === 0 ? -halfW * 0.85 : edge === 1 ? halfW * 0.85 : (Math.random() - 0.5) * halfW;
    const y = edge === 2 ? -halfH * 0.85 : edge === 3 ? halfH * 0.85 : (Math.random() - 0.5) * halfH;
    const speed = 130 + Math.random() * 140;
    const angle = Math.atan2(-y, -x) + (Math.random() - 0.5) * 0.7;
    current.push(
      createTypedBody({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        bodyType: Math.random() < 0.5 ? 'comet' : 'asteroid',
        player: true,
      })
    );
  }

  const effectiveG = BASE_G * gravity;
  const subSteps = 2;
  const subDt = dt / subSteps;

  for (let s = 0; s < subSteps; s++) {
    computeOrbitAccelerations(current, zones, effectiveG, chaosLevel);

    for (let i = 0; i < current.length; i++) {
      const b = current[i];
      if (b.frozen) continue;
      b.x += b.vx * subDt + 0.5 * b.ax * subDt * subDt;
      b.y += b.vy * subDt + 0.5 * b.ay * subDt * subDt;
      if (b.z !== undefined && b.vz !== undefined) {
        b.z += b.vz * subDt;
        b.vz *= 0.99;
      }
    }

    const prevAx = current.map((b) => b.ax);
    const prevAy = current.map((b) => b.ay);

    computeOrbitAccelerations(current, zones, effectiveG, chaosLevel);

    for (let i = 0; i < current.length; i++) {
      const b = current[i];
      if (b.frozen) continue;
      b.vx += 0.5 * (prevAx[i] + b.ax) * subDt;
      b.vy += 0.5 * (prevAy[i] + b.ay) * subDt;
    }

    applyBoundaries(current, halfW, halfH, boundaryMode);

    // Rich collisions (merge, black hole consume, bounce, or shatter)
    const removed = new Set<number>();
    const spawned: Body[] = [];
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
          // "Touched by the player" spreads through collisions (chain reactions keep their credit).
          const touched = Boolean(acc.player || other.player);
          if (touched) {
            acc.player = true;
            other.player = true;
          }
          const isAccBH = acc.bodyType === 'black_hole';
          const isOtherBH = other.bodyType === 'black_hole';

          if (isAccBH || isOtherBH) {
            const bh = isAccBH ? acc : other;
            const victim = isAccBH ? other : acc;
            const bhRelSpeed = Math.hypot(victim.vx - bh.vx, victim.vy - bh.vy);
            const bhReduced = (bh.mass * victim.mass) / (bh.mass + victim.mass);
            const bhEnergy = 0.5 * bhReduced * bhRelSpeed * bhRelSpeed;
            const totalMass = bh.mass + victim.mass;
            if (!bh.frozen) {
              bh.vx = (bh.mass * bh.vx + victim.mass * victim.vx) / totalMass;
              bh.vy = (bh.mass * bh.vy + victim.mass * victim.vy) / totalMass;
            }
            bh.mass = totalMass;
            bh.radius = Math.max(12, radiusFromMass(totalMass) * 0.72);
            acc = bh;
            removed.add(j);
            spawnParticles(particles, victim.x, victim.y, 16, '#a855f7', 160, maxParticles);
            events.push({
              kind: 'blackhole',
              x: bh.x,
              y: bh.y,
              text: `${bh.name ?? 'Black Hole'} consumed ${victim.name ?? 'matter'}`,
              energy: bhEnergy,
              mass: victim.mass,
              victimType: victim.bodyType,
              otherType: 'black_hole',
              player: touched,
            });
            shake = Math.max(shake, 4);
            continue;
          }

          const relVx = other.vx - acc.vx;
          const relVy = other.vy - acc.vy;
          const relSpeed = Math.hypot(relVx, relVy);
          const massRatio = Math.max(acc.mass, other.mass) / Math.max(0.1, Math.min(acc.mass, other.mass));

          if (relSpeed > 235 && massRatio < 18 && current.length + spawned.length < maxBodies - 6) {
            // High-energy shatter / explosion!
            const shatterEnergy = 0.5 * (acc.mass * other.mass / (acc.mass + other.mass)) * relSpeed * relSpeed;
            const shatterTypeA = acc.bodyType;
            const shatterTypeB = other.bodyType;
            removed.add(j);
            const cx = (acc.mass * acc.x + other.mass * other.x) / (acc.mass + other.mass);
            const cy = (acc.mass * acc.y + other.mass * other.y) / (acc.mass + other.mass);
            const cvx = (acc.mass * acc.vx + other.mass * other.vx) / (acc.mass + other.mass);
            const cvy = (acc.mass * acc.vy + other.mass * other.vy) / (acc.mass + other.mass);
            const totalM = acc.mass + other.mass;
            const fragCount = Math.min(6, Math.max(3, Math.floor(totalM / 12)));
            const fragMass = Math.max(0.8, (totalM * 0.45) / fragCount);

            acc.mass = totalM * 0.55;
            acc.radius = radiusFromMass(acc.mass);
            acc.vx = cvx;
            acc.vy = cvy;
            acc.temperature = Math.min(20000, (acc.temperature ?? 300) + 1800);

            for (let f = 0; f < fragCount; f++) {
              const ang = (f / fragCount) * Math.PI * 2 + Math.random() * 0.5;
              const eject = 85 + Math.random() * 110;
              spawned.push(
                createTypedBody({
                  x: cx + Math.cos(ang) * (acc.radius + 6),
                  y: cy + Math.sin(ang) * (acc.radius + 6),
                  vx: cvx + Math.cos(ang) * eject,
                  vy: cvy + Math.sin(ang) * eject,
                  mass: fragMass,
                  bodyType: 'asteroid',
                  player: touched,
                })
              );
            }

            spawnParticles(particles, cx, cy, 24, '#fb923c', 260, maxParticles);
            events.push({
              kind: 'shatter',
              x: cx,
              y: cy,
              text: `High-speed impact shattered into ${fragCount} fragments!`,
              energy: shatterEnergy,
              mass: totalM,
              victimType: shatterTypeB,
              otherType: shatterTypeA,
              player: touched,
            });
            shake = Math.max(shake, 8);
          } else if (relSpeed > 155 && relSpeed <= 235 && Math.min(acc.mass, other.mass) < 25) {
            // Elastic bounce
            const dist = Math.max(0.01, Math.hypot(dx, dy));
            const nx = dx / dist;
            const ny = dy / dist;
            const overlap = minDist - dist;
            if (!acc.frozen) {
              acc.x -= nx * overlap * 0.5;
              acc.y -= ny * overlap * 0.5;
            }
            if (!other.frozen) {
              other.x += nx * overlap * 0.5;
              other.y += ny * overlap * 0.5;
            }
            const vn = relVx * nx + relVy * ny;
            if (vn < 0) {
              const restitution = 0.86;
              const impulse = (-(1 + restitution) * vn) / (1 / acc.mass + 1 / other.mass);
              if (!acc.frozen) {
                acc.vx -= (impulse / acc.mass) * nx;
                acc.vy -= (impulse / acc.mass) * ny;
              }
              if (!other.frozen) {
                other.vx += (impulse / other.mass) * nx;
                other.vy += (impulse / other.mass) * ny;
              }
              spawnParticles(particles, (acc.x + other.x) * 0.5, (acc.y + other.y) * 0.5, 8, '#fde047', 120, maxParticles);
              events.push({
                kind: 'bounce',
                x: (acc.x + other.x) * 0.5,
                y: (acc.y + other.y) * 0.5,
                text: 'Bodies bounced off each other',
                energy: 0.5 * (acc.mass * other.mass / (acc.mass + other.mass)) * vn * vn,
                mass: acc.mass + other.mass,
                victimType: other.bodyType,
                otherType: acc.bodyType,
                player: touched,
              });
            }
          } else {
            // Standard momentum-conserving merge
            const mergeEnergy = 0.5 * (acc.mass * other.mass / (acc.mass + other.mass)) * relSpeed * relSpeed;
            const mergeTypeA = acc.bodyType;
            const mergeTypeB = other.bodyType;
            const dominant = acc.mass >= other.mass ? acc : other;
            const merged = mergeTwoBodies(acc, other);
            merged.bodyType = dominant.bodyType ?? 'planet';
            merged.name = dominant.name;
            merged.frozen = dominant.frozen;
            merged.player = touched || undefined;
            merged.temperature = Math.min(
              18000,
              Math.max(acc.temperature ?? 290, other.temperature ?? 290) + 450
            );
            if (merged.mass >= 750 && merged.bodyType === 'planet') {
              merged.bodyType = 'star';
              merged.color = '#fbbf24';
              merged.temperature = 5800;
            }
            acc = merged;
            removed.add(j);
            spawnParticles(particles, merged.x, merged.y, 12, merged.color, 130, maxParticles);
            events.push({
              kind: 'merge',
              x: merged.x,
              y: merged.y,
              text: `Bodies merged (${merged.mass.toFixed(0)} M)`,
              energy: mergeEnergy,
              mass: merged.mass,
              victimType: mergeTypeB,
              otherType: mergeTypeA,
              player: touched,
            });
            shake = Math.max(shake, 3);
          }
        }
      }

      next.push(acc);
    }

    current = next.concat(spawned);
  }

  // Hawking evaporation + thermal cooling + trails
  for (let i = current.length - 1; i >= 0; i--) {
    const b = current[i];
    if (b.bodyType === 'black_hole' && hawkingEvaporation) {
      b.mass -= dt * 18;
      if (b.mass <= 40) {
        spawnParticles(particles, b.x, b.y, 28, '#e879f9', 260, maxParticles);
        events.push({
          kind: 'explode',
          x: b.x,
          y: b.y,
          text: `${b.name ?? 'Black Hole'} evaporated in a flash!`,
          energy: 0,
          mass: b.mass,
          victimType: 'black_hole',
          player: Boolean(b.player),
        });
        current.splice(i, 1);
        continue;
      }
      b.radius = Math.max(10, radiusFromMass(b.mass) * 0.72);
    }

    if (b.temperature !== undefined && b.bodyType !== 'star' && b.bodyType !== 'neutron_star') {
      b.temperature = Math.max(150, b.temperature - dt * 65);
    }

    if (trailLength > 0) {
      const speed = Math.hypot(b.vx, b.vy);
      b.trail.push({ x: b.x, y: b.y, speed });
      if (b.trail.length > trailLength) {
        b.trail.splice(0, b.trail.length - trailLength);
      }
    } else if (b.trail.length > 0) {
      b.trail.length = 0;
    }
  }

  return { bodies: current, events, shake };
}

export function triggerSupernova(
  bodies: Body[],
  particles: SimParticle[],
  maxBodies: number,
  maxParticles: number
): { bodies: Body[]; message: string; shake: number; x?: number; y?: number; mass?: number; wasStar?: boolean } {
  const stars = bodies.filter((b) => b.bodyType === 'star' || b.mass >= 400);
  const target = stars.length > 0
    ? stars.reduce((a, b) => (a.mass >= b.mass ? a : b))
    : bodies[0];

  if (!target) {
    return { bodies, message: 'No bodies to detonate!', shake: 0 };
  }

  const remaining = bodies.filter((b) => b.id !== target.id);
  const debrisCount = Math.min(16, Math.max(6, maxBodies - remaining.length));
  const debrisMass = Math.max(2, (target.mass * 0.4) / debrisCount);

  for (let i = 0; i < debrisCount; i++) {
    const angle = (i / debrisCount) * Math.PI * 2 + Math.random() * 0.25;
    const speed = 150 + Math.random() * 190;
    remaining.push(
      createTypedBody({
        x: target.x + Math.cos(angle) * (target.radius + 10),
        y: target.y + Math.sin(angle) * (target.radius + 10),
        vx: target.vx + Math.cos(angle) * speed,
        vy: target.vy + Math.sin(angle) * speed,
        mass: debrisMass,
        bodyType: i % 3 === 0 ? 'comet' : 'asteroid',
        color: i % 2 === 0 ? '#fb923c' : '#38bdf8',
      })
    );
  }

  // Shockwave pushes nearby bodies outward
  for (const b of remaining) {
    const dx = b.x - target.x;
    const dy = b.y - target.y;
    const dist = Math.max(25, Math.hypot(dx, dy));
    if (dist < 420 && !b.frozen) {
      const push = (1 - dist / 420) * 180;
      b.vx += (dx / dist) * push;
      b.vy += (dy / dist) * push;
      b.temperature = Math.min(15000, (b.temperature ?? 300) + 3200);
    }
  }

  // Leave a compact neutron star core
  remaining.push(
    createTypedBody({
      x: target.x,
      y: target.y,
      vx: target.vx,
      vy: target.vy,
      mass: Math.max(120, target.mass * 0.35),
      bodyType: 'neutron_star',
      name: 'Remnant Pulsar',
    })
  );

  spawnParticles(particles, target.x, target.y, 70, '#fbbf24', 340, maxParticles);
  spawnParticles(particles, target.x, target.y, 40, '#38bdf8', 260, maxParticles);

  return {
    bodies: remaining,
    message: `SUPERNOVA! ${target.name ?? 'Star'} exploded into a pulsar & ${debrisCount} shards!`,
    shake: 18,
    x: target.x,
    y: target.y,
    mass: target.mass,
    wasStar: target.bodyType === 'star',
  };
}

export function triggerRogueStar(bodies: Body[], halfW: number, halfH: number): string {
  const fromLeft = Math.random() < 0.5;
  const x = fromLeft ? -halfW * 0.88 : halfW * 0.88;
  const y = (Math.random() - 0.5) * halfH * 0.9;
  const vx = (fromLeft ? 1 : -1) * (160 + Math.random() * 90);
  const vy = -y * 0.35 + (Math.random() - 0.5) * 60;

  bodies.push(
    createTypedBody({
      x,
      y,
      vx,
      vy,
      mass: 1100,
      bodyType: 'star',
      color: '#f43f5e',
      name: 'Rogue Red Giant',
    })
  );
  return 'Rogue Red Giant tore through the system!';
}

export function triggerPlanetKiller(bodies: Body[], halfW: number, halfH: number): string {
  const angle = Math.random() * Math.PI * 2;
  const dist = Math.min(halfW, halfH) * 0.85;
  const x = Math.cos(angle) * dist;
  const y = Math.sin(angle) * dist;
  const speed = 290;
  bodies.push(
    createTypedBody({
      x,
      y,
      vx: -Math.cos(angle) * speed,
      vy: -Math.sin(angle) * speed,
      mass: 48,
      bodyType: 'asteroid',
      color: '#ef4444',
      name: 'Planet-Killer Asteroid',
    })
  );
  return 'Planet-Killer Asteroid incoming at hypervelocity!';
}

export function triggerSolarFlare(bodies: Body[], particles: SimParticle[], maxParticles: number): string {
  const star = bodies.find((b) => b.bodyType === 'star' || b.mass >= 400) ?? bodies[0];
  if (!star) return 'No star available for solar flare.';
  spawnParticles(particles, star.x, star.y, 45, '#fde047', 300, maxParticles);
  for (const b of bodies) {
    if (b.id === star.id || b.frozen) continue;
    const dx = b.x - star.x;
    const dy = b.y - star.y;
    const dist = Math.max(20, Math.hypot(dx, dy));
    const boost = 95 / Math.sqrt(dist / 60);
    b.vx += (dx / dist) * boost;
    b.vy += (dy / dist) * boost;
    b.temperature = Math.min(12000, (b.temperature ?? 300) + 2200);
  }
  return `Massive Solar Flare erupted from ${star.name ?? 'Star'}!`;
}

export function analyzeOrbitStability(bodies: Body[], recentEvents: number): {
  label: 'Stable' | 'Chaotic' | 'Falling Apart';
  color: string;
} {
  if (bodies.length <= 1) return { label: 'Stable', color: '#4ade80' };

  let totalSpeed = 0;
  let escaping = 0;
  const centerMass = bodies.reduce((sum, b) => sum + b.mass, 0);

  for (const b of bodies) {
    const s = Math.hypot(b.vx, b.vy);
    totalSpeed += s;
    const dist = Math.max(20, Math.hypot(b.x, b.y));
    const vEsc = Math.sqrt((2 * BASE_G * centerMass) / dist);
    if (s > vEsc * 1.15) escaping++;
  }

  const avgSpeed = totalSpeed / bodies.length;
  if (recentEvents >= 3 || escaping > bodies.length * 0.45 || avgSpeed > 320) {
    return { label: 'Falling Apart', color: '#fb7185' };
  }
  if (recentEvents >= 1 || escaping > 0 || avgSpeed > 180) {
    return { label: 'Chaotic', color: '#fbbf24' };
  }
  return { label: 'Stable', color: '#4ade80' };
}

export function inspectBody(
  body: Body,
  allBodies: Body[],
  gravity: number
): {
  speed: number;
  primaryName: string;
  orbitStatus: string;
} {
  const speed = Math.hypot(body.vx, body.vy);
  let primary: Body | null = null;
  let bestForce = 0;

  for (const other of allBodies) {
    if (other.id === body.id) continue;
    const dSq = Math.max(100, (other.x - body.x) ** 2 + (other.y - body.y) ** 2);
    const pull = other.mass / dSq;
    if (pull > bestForce && other.mass > body.mass) {
      bestForce = pull;
      primary = other;
    }
  }

  if (!primary) {
    return { speed, primaryName: 'None (Dominant)', orbitStatus: 'System Anchor' };
  }

  const dist = Math.max(10, Math.hypot(primary.x - body.x, primary.y - body.y));
  const relSpeed = Math.hypot(body.vx - primary.vx, body.vy - primary.vy);
  const vEsc = Math.sqrt((2 * BASE_G * gravity * (primary.mass + body.mass)) / dist);

  return {
    speed,
    primaryName: primary.name ?? `Body #${primary.id}`,
    orbitStatus: relSpeed < vEsc ? 'Bound Orbit' : 'Escaping',
  };
}

export function createBodyId(): number {
  return allocateBodyId();
}

export const ORBIT_RADIUS_CONST = RADIUS_CONSTANT;
