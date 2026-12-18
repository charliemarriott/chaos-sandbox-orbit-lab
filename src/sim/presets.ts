import { BASE_G } from './nbody';
import { createTypedBody } from './orbitLab';
import type { Body, PendulumState, PresetDefinition } from './types';

export function circularOrbitSpeed(centralMass: number, distance: number, gravity = 1): number {
  return Math.sqrt((BASE_G * gravity * centralMass) / distance);
}

export function zeroSystemMomentum(bodies: Body[]): Body[] {
  let totalM = 0;
  let px = 0;
  let py = 0;
  for (const b of bodies) {
    totalM += b.mass;
    px += b.mass * b.vx;
    py += b.mass * b.vy;
  }
  if (totalM > 0) {
    const vxDrift = px / totalM;
    const vyDrift = py / totalM;
    for (const b of bodies) {
      b.vx -= vxDrift;
      b.vy -= vyDrift;
    }
  }
  return bodies;
}

export const PRESETS: PresetDefinition[] = [
  {
    id: 'binary-star',
    name: 'Binary Star',
    mode: 'nbody',
    description: 'Two stars in balanced orbit with outer planets',
    gravity: 1,
    createBodies: (): Body[] => {
      const mStar = 700;
      const r = 64;
      const vStar = Math.sqrt((BASE_G * mStar) / (4 * r));

      return zeroSystemMomentum([
        createTypedBody({ x: -r, y: 0, vx: 0, vy: -vStar, mass: mStar, bodyType: 'star', color: '#fbbf24', name: 'Sol Alpha' }),
        createTypedBody({ x: r, y: 0, vx: 0, vy: vStar, mass: mStar, bodyType: 'star', color: '#38bdf8', name: 'Sol Beta' }),
        createTypedBody({
          x: 0,
          y: -230,
          vx: circularOrbitSpeed(mStar * 2, 230),
          vy: 0,
          mass: 6,
          bodyType: 'planet',
          color: '#a7f3d0',
          name: 'Circumbinary I',
        }),
        createTypedBody({
          x: 0,
          y: 280,
          vx: -circularOrbitSpeed(mStar * 2, 280),
          vy: 0,
          mass: 10,
          bodyType: 'planet',
          color: '#c084fc',
          name: 'Circumbinary II',
        }),
      ]);
    },
  },
  {
    id: 'mini-solar-system',
    name: 'Solar System',
    mode: 'nbody',
    description: 'Central star with planets, moon, and asteroid',
    gravity: 1,
    createBodies: (): Body[] => {
      const sunMass = 1400;
      const planets = [
        { dist: 72, mass: 3, color: '#94a3b8', type: 'planet' as const, name: 'Mercury' },
        { dist: 120, mass: 8, color: '#38bdf8', type: 'planet' as const, name: 'Terra' },
        { dist: 180, mass: 14, color: '#34d399', type: 'planet' as const, name: 'Gaia' },
        { dist: 255, mass: 32, color: '#f472b6', type: 'planet' as const, name: 'Jove' },
      ];

      const bodies: Body[] = [
        createTypedBody({ x: 0, y: 0, vx: 0, vy: 0, mass: sunMass, bodyType: 'star', color: '#fbbf24', name: 'Helios' }),
      ];

      planets.forEach((p, idx) => {
        const angle = idx * 1.25;
        const x = Math.cos(angle) * p.dist;
        const y = Math.sin(angle) * p.dist;
        const speed = circularOrbitSpeed(sunMass, p.dist);
        const vx = -Math.sin(angle) * speed;
        const vy = Math.cos(angle) * speed;
        bodies.push(createTypedBody({ x, y, vx, vy, mass: p.mass, bodyType: p.type, color: p.color, name: p.name }));
      });

      return zeroSystemMomentum(bodies);
    },
  },
  {
    id: 'three-body-chaos',
    name: 'Three-Body Chaos',
    mode: 'nbody',
    description: 'Asymmetric trinary star dance with unpredictable ejections',
    gravity: 1,
    createBodies: (): Body[] =>
      zeroSystemMomentum([
        createTypedBody({ x: -110, y: -40, vx: 45, vy: 70, mass: 680, bodyType: 'star', color: '#fbbf24', name: 'Trisolaris A' }),
        createTypedBody({ x: 110, y: -30, vx: -55, vy: 35, mass: 620, bodyType: 'star', color: '#f472b6', name: 'Trisolaris B' }),
        createTypedBody({ x: 0, y: 115, vx: 15, vy: -95, mass: 740, bodyType: 'star', color: '#38bdf8', name: 'Trisolaris C' }),
        createTypedBody({ x: 20, y: -180, vx: 115, vy: 20, mass: 8, bodyType: 'planet', color: '#4ade80', name: 'Wanderer' }),
      ]),
  },
  {
    id: 'asteroid-belt',
    name: 'Asteroid Belt',
    mode: 'nbody',
    description: 'Dense ring of rocks orbiting a central star & shepherd giant',
    gravity: 1,
    createBodies: (): Body[] => {
      const sunMass = 1500;
      const bodies: Body[] = [
        createTypedBody({ x: 0, y: 0, vx: 0, vy: 0, mass: sunMass, bodyType: 'star', color: '#fbbf24', name: 'Central Star' }),
      ];

      for (let i = 0; i < 36; i++) {
        const angle = (i / 36) * Math.PI * 2;
        const dist = 125 + (i % 5) * 14;
        const speed = circularOrbitSpeed(sunMass, dist);
        bodies.push(
          createTypedBody({
            x: Math.cos(angle) * dist,
            y: Math.sin(angle) * dist,
            vx: -Math.sin(angle) * speed,
            vy: Math.cos(angle) * speed,
            mass: 1 + (i % 3) * 0.6,
            bodyType: 'asteroid',
          })
        );
      }

      const jDist = 235;
      const jSpeed = circularOrbitSpeed(sunMass, jDist);
      bodies.push(
        createTypedBody({
          x: jDist,
          y: 0,
          vx: 0,
          vy: jSpeed,
          mass: 48,
          bodyType: 'planet',
          color: '#fb923c',
          name: 'Shepherd Giant',
        })
      );

      return zeroSystemMomentum(bodies);
    },
  },
  {
    id: 'galaxy-collision',
    name: 'Galaxy Collision',
    mode: 'nbody',
    description: 'Two swirling mini-galaxies colliding in slow motion',
    gravity: 1,
    createBodies: (): Body[] => {
      const bodies: Body[] = [];
      const addCluster = (cx: number, cy: number, dvx: number, dvy: number, coreColor: string, spin: number) => {
        const coreMass = 1100;
        bodies.push(createTypedBody({ x: cx, y: cy, vx: dvx, vy: dvy, mass: coreMass, bodyType: 'star', color: coreColor, name: 'Galactic Core' }));
        for (let i = 0; i < 16; i++) {
          const angle = (i / 16) * Math.PI * 2;
          const dist = 48 + (i % 4) * 26;
          const speed = circularOrbitSpeed(coreMass, dist) * spin;
          bodies.push(
            createTypedBody({
              x: cx + Math.cos(angle) * dist,
              y: cy + Math.sin(angle) * dist,
              vx: dvx - Math.sin(angle) * speed,
              vy: dvy + Math.cos(angle) * speed,
              mass: 2 + (i % 4) * 2,
              bodyType: i % 4 === 0 ? 'planet' : 'asteroid',
              color: coreColor === '#fbbf24' ? '#93c5fd' : '#f9a8d4',
            })
          );
        }
      };

      addCluster(-150, -50, 42, 18, '#fbbf24', 1);
      addCluster(150, 50, -42, -18, '#c084fc', -1);
      return zeroSystemMomentum(bodies);
    },
  },
  {
    id: 'black-hole-frenzy',
    name: 'Black Hole Feeding Frenzy',
    mode: 'nbody',
    description: 'Supermassive singularity devouring an accretion ring',
    gravity: 1,
    createBodies: (): Body[] => {
      const bhMass = 2600;
      const bodies: Body[] = [
        createTypedBody({ x: 0, y: 0, vx: 0, vy: 0, mass: bhMass, bodyType: 'black_hole', name: 'Sagittarius A*' }),
      ];

      for (let i = 0; i < 30; i++) {
        const angle = (i / 30) * Math.PI * 2;
        const dist = 95 + (i % 6) * 26;
        const speed = circularOrbitSpeed(bhMass, dist) * (0.72 + (i % 4) * 0.12);
        bodies.push(
          createTypedBody({
            x: Math.cos(angle) * dist,
            y: Math.sin(angle) * dist,
            vx: -Math.sin(angle) * speed,
            vy: Math.cos(angle) * speed,
            mass: 3 + (i % 5) * 4,
            bodyType: i % 5 === 0 ? 'comet' : 'planet',
          })
        );
      }

      return zeroSystemMomentum(bodies);
    },
  },
  {
    id: 'figure-8',
    name: 'Figure-8 Orbit',
    mode: 'nbody',
    description: 'Classic Chenciner–Montgomery three-body choreography',
    gravity: 1,
    createBodies: (): Body[] => {
      const scalePos = 140;
      const mass = 300;
      const scaleVel = Math.sqrt((BASE_G * mass) / scalePos);

      const x1 = 0.97000436 * scalePos;
      const y1 = -0.24308753 * scalePos;
      const vx3 = -0.93240737 * scaleVel;
      const vy3 = -0.86473146 * scaleVel;

      return [
        createTypedBody({ x: x1, y: y1, vx: -vx3 / 2, vy: -vy3 / 2, mass, bodyType: 'star', color: '#38bdf8', name: 'Node 1' }),
        createTypedBody({ x: -x1, y: -y1, vx: -vx3 / 2, vy: -vy3 / 2, mass, bodyType: 'star', color: '#f472b6', name: 'Node 2' }),
        createTypedBody({ x: 0, y: 0, vx: vx3, vy: vy3, mass, bodyType: 'star', color: '#fbbf24', name: 'Node 3' }),
      ];
    },
  },
  {
    id: 'supernova-scatter',
    name: 'Supernova Scatter',
    mode: 'nbody',
    description: 'Dense proto-cluster collapsing and scattering into orbits',
    gravity: 1,
    createBodies: (): Body[] => {
      const bodies: Body[] = [
        createTypedBody({ x: 0, y: 0, vx: 0, vy: 0, mass: 950, bodyType: 'star', color: '#fbbf24', name: 'Proto-Star' }),
      ];

      const count = 24;
      for (let i = 0; i < count; i++) {
        const angle = (i / count) * Math.PI * 2 + (i % 3) * 0.12;
        const dist = 65 + ((i * 37) % 190);
        const speed = circularOrbitSpeed(950, dist) * (0.75 + ((i * 19) % 45) / 100);
        const mass = 2 + ((i * 7) % 14);
        bodies.push(
          createTypedBody({
            x: Math.cos(angle) * dist,
            y: Math.sin(angle) * dist,
            vx: -Math.sin(angle) * speed,
            vy: Math.cos(angle) * speed,
            mass,
            bodyType: 'planet',
          })
        );
      }

      return zeroSystemMomentum(bodies);
    },
  },
  {
    id: 'chaotic-pendulum',
    name: 'Chaotic Pendulum',
    mode: 'pendulum',
    description: 'High-energy double pendulum exhibiting sensitive chaos',
    gravity: 1,
    createPendulum: (): PendulumState => ({
      theta1: Math.PI * 0.72,
      omega1: 0.4,
      theta2: Math.PI * 0.95,
      omega2: -0.6,
      l1: 120,
      l2: 120,
      m1: 12,
      m2: 12,
      trail1: [],
      trail2: [],
    }),
  },
];

export function createRandomUniverse(): Body[] {
  const starCount = 1 + Math.floor(Math.random() * 2);
  const bodies: Body[] = [];

  for (let s = 0; s < starCount; s++) {
    const angle = (s / starCount) * Math.PI * 2;
    const dist = starCount === 1 ? 0 : 75;
    bodies.push(
      createTypedBody({
        x: Math.cos(angle) * dist,
        y: Math.sin(angle) * dist,
        vx: starCount === 1 ? 0 : -Math.sin(angle) * 75,
        vy: starCount === 1 ? 0 : Math.cos(angle) * 75,
        mass: 700 + Math.random() * 600,
        bodyType: Math.random() < 0.2 ? 'black_hole' : 'star',
      })
    );
  }

  const orbiterCount = 14 + Math.floor(Math.random() * 14);
  for (let i = 0; i < orbiterCount; i++) {
    const angle = Math.random() * Math.PI * 2;
    const dist = 90 + Math.random() * 190;
    const speed = circularOrbitSpeed(900 * starCount, dist) * (0.75 + Math.random() * 0.45);
    const types = ['planet', 'moon', 'asteroid', 'comet', 'rogue_planet'] as const;
    const bodyType = types[Math.floor(Math.random() * types.length)];
    bodies.push(
      createTypedBody({
        x: Math.cos(angle) * dist,
        y: Math.sin(angle) * dist,
        vx: -Math.sin(angle) * speed,
        vy: Math.cos(angle) * speed,
        bodyType,
      })
    );
  }

  return zeroSystemMomentum(bodies);
}

export function spawnBinarySystem(cx: number, cy: number): Body[] {
  const m = 650;
  const r = 45;
  const v = Math.sqrt((BASE_G * m) / (4 * r));
  return [
    createTypedBody({ x: cx - r, y: cy, vx: 0, vy: -v, mass: m, bodyType: 'star', color: '#fbbf24' }),
    createTypedBody({ x: cx + r, y: cy, vx: 0, vy: v, mass: m, bodyType: 'star', color: '#38bdf8' }),
  ];
}

export function spawnTrinarySystem(cx: number, cy: number): Body[] {
  const m = 550;
  const r = 55;
  const v = Math.sqrt((BASE_G * m) / (r * Math.sqrt(3))) * 0.95;
  return [0, 1, 2].map((i) => {
    const a = (i / 3) * Math.PI * 2;
    return createTypedBody({
      x: cx + Math.cos(a) * r,
      y: cy + Math.sin(a) * r,
      vx: -Math.sin(a) * v,
      vy: Math.cos(a) * v,
      mass: m,
      bodyType: 'star',
      color: ['#fbbf24', '#38bdf8', '#f472b6'][i],
    });
  });
}

export function getPresetById(id: string): PresetDefinition {
  return PRESETS.find((p) => p.id === id) ?? PRESETS[0];
}
