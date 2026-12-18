import { describe, expect, it } from 'vitest';
import {
  RADIUS_CONSTANT,
  createBody,
  mergeTwoBodies,
  resolveCollisions,
  stepNBody,
} from '../nbody';
import {
  applyBoundaries,
  createTypedBody,
  stepOrbitSimulation,
} from '../orbitLab';
import { stepPendulum } from '../pendulum';
import { getPresetById } from '../presets';

describe('N-Body Gravity Physics', () => {
  it('conserves mass, momentum, and computes r = c * m^(1/3) on merge', () => {
    const a = createBody({ x: 0, y: 0, vx: 12, vy: -4, mass: 20 });
    const b = createBody({ x: 3, y: 4, vx: -6, vy: 8, mass: 60 });

    const totalMass = a.mass + b.mass;
    const pxBefore = a.mass * a.vx + b.mass * b.vx;
    const pyBefore = a.mass * a.vy + b.mass * b.vy;

    const merged = mergeTwoBodies(a, b);

    expect(merged.mass).toBeCloseTo(totalMass, 8);
    expect(merged.mass * merged.vx).toBeCloseTo(pxBefore, 8);
    expect(merged.mass * merged.vy).toBeCloseTo(pyBefore, 8);
    expect(merged.radius).toBeCloseTo(RADIUS_CONSTANT * Math.cbrt(totalMass), 8);
  });

  it('resolves overlapping bodies via collision merging', () => {
    const a = createBody({ x: 0, y: 0, vx: 5, vy: 0, mass: 100 });
    const b = createBody({ x: 2, y: 1, vx: -5, vy: 0, mass: 100 });

    const result = resolveCollisions([a, b]);
    expect(result).toHaveLength(1);
    expect(result[0].mass).toBe(200);
    expect(result[0].vx).toBeCloseTo(0, 8);
  });

  it('remains free of NaN and Infinity over 1,000 steps', () => {
    let bodies = getPresetById('supernova-scatter').createBodies!();

    for (let i = 0; i < 1000; i++) {
      bodies = stepNBody(bodies, 1 / 60, 1.0, 50);
    }

    expect(bodies.length).toBeGreaterThan(0);
    for (const b of bodies) {
      expect(Number.isFinite(b.x)).toBe(true);
      expect(Number.isFinite(b.y)).toBe(true);
      expect(Number.isFinite(b.vx)).toBe(true);
      expect(Number.isFinite(b.vy)).toBe(true);
      expect(Number.isFinite(b.mass)).toBe(true);
      expect(Number.isFinite(b.radius)).toBe(true);
    }
  });
});

describe('Orbit Lab Boundaries & Black Holes', () => {
  it('keeps binary stars inside screen boundaries in bounce mode', () => {
    const star = createTypedBody({ x: 450, y: 0, vx: 200, vy: 0, mass: 700, bodyType: 'star' });
    applyBoundaries([star], 400, 300, 'bounce');
    expect(star.x).toBeLessThanOrEqual(400);
    expect(star.vx).toBeLessThan(0);
  });

  it('black hole absorbs colliding matter and grows in mass', () => {
    const bh = createTypedBody({ x: 0, y: 0, vx: 0, vy: 0, mass: 2000, bodyType: 'black_hole' });
    const planet = createTypedBody({ x: 4, y: 0, vx: 0, vy: 0, mass: 40, bodyType: 'planet' });

    const res = stepOrbitSimulation({
      bodies: [bh, planet],
      zones: [],
      particles: [],
      dt: 1 / 60,
      gravity: 1,
      trailLength: 20,
      chaosLevel: 0,
      boundaryMode: 'bounce',
      halfW: 500,
      halfH: 400,
      maxBodies: 100,
      maxParticles: 200,
      hawkingEvaporation: false,
    });

    expect(res.bodies).toHaveLength(1);
    expect(res.bodies[0].mass).toBe(2040);
    expect(res.events.some((e) => e.kind === 'blackhole')).toBe(true);
  });
});

describe('Double Pendulum RK4 Physics', () => {
  it('remains free of NaN and Infinity over 1,000 steps', () => {
    let state = getPresetById('chaotic-pendulum').createPendulum!();

    for (let i = 0; i < 1000; i++) {
      state = stepPendulum(state, 1 / 60, 1.2, 60);
    }

    expect(Number.isFinite(state.theta1)).toBe(true);
    expect(Number.isFinite(state.omega1)).toBe(true);
    expect(Number.isFinite(state.theta2)).toBe(true);
    expect(Number.isFinite(state.omega2)).toBe(true);
  });
});
