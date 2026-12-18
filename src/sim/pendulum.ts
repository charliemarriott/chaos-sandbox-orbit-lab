import type { PendulumState } from './types';

export const BASE_PENDULUM_G = 900;

interface PendulumDeriv {
  dTheta1: number;
  dOmega1: number;
  dTheta2: number;
  dOmega2: number;
}

function derivatives(
  theta1: number,
  omega1: number,
  theta2: number,
  omega2: number,
  l1: number,
  l2: number,
  m1: number,
  m2: number,
  g: number
): PendulumDeriv {
  const delta = theta1 - theta2;
  const sinDelta = Math.sin(delta);
  const cosDelta = Math.cos(delta);
  const den = 2 * m1 + m2 - m2 * Math.cos(2 * theta1 - 2 * theta2);
  const safeDen = Math.abs(den) < 1e-6 ? 1e-6 : den;

  const num1 =
    -g * (2 * m1 + m2) * Math.sin(theta1) -
    m2 * g * Math.sin(theta1 - 2 * theta2) -
    2 * sinDelta * m2 * (omega2 * omega2 * l2 + omega1 * omega1 * l1 * cosDelta);

  const num2 =
    2 *
    sinDelta *
    (omega1 * omega1 * l1 * (m1 + m2) +
      g * (m1 + m2) * Math.cos(theta1) +
      omega2 * omega2 * l2 * m2 * cosDelta);

  return {
    dTheta1: omega1,
    dOmega1: num1 / (l1 * safeDen),
    dTheta2: omega2,
    dOmega2: num2 / (l2 * safeDen),
  };
}

export function stepPendulum(
  state: PendulumState,
  dt: number,
  gravity: number,
  trailLength: number
): PendulumState {
  if (dt <= 0) return state;

  const g = BASE_PENDULUM_G * gravity;
  const subSteps = 4;
  const h = dt / subSteps;

  let { theta1, omega1, theta2, omega2 } = state;
  const { l1, l2, m1, m2 } = state;

  for (let i = 0; i < subSteps; i++) {
    const k1 = derivatives(theta1, omega1, theta2, omega2, l1, l2, m1, m2, g);

    const k2 = derivatives(
      theta1 + 0.5 * h * k1.dTheta1,
      omega1 + 0.5 * h * k1.dOmega1,
      theta2 + 0.5 * h * k1.dTheta2,
      omega2 + 0.5 * h * k1.dOmega2,
      l1,
      l2,
      m1,
      m2,
      g
    );

    const k3 = derivatives(
      theta1 + 0.5 * h * k2.dTheta1,
      omega1 + 0.5 * h * k2.dOmega1,
      theta2 + 0.5 * h * k2.dTheta2,
      omega2 + 0.5 * h * k2.dOmega2,
      l1,
      l2,
      m1,
      m2,
      g
    );

    const k4 = derivatives(
      theta1 + h * k3.dTheta1,
      omega1 + h * k3.dOmega1,
      theta2 + h * k3.dTheta2,
      omega2 + h * k3.dOmega2,
      l1,
      l2,
      m1,
      m2,
      g
    );

    theta1 += (h / 6) * (k1.dTheta1 + 2 * k2.dTheta1 + 2 * k3.dTheta1 + k4.dTheta1);
    omega1 += (h / 6) * (k1.dOmega1 + 2 * k2.dOmega1 + 2 * k3.dOmega1 + k4.dOmega1);
    theta2 += (h / 6) * (k1.dTheta2 + 2 * k2.dTheta2 + 2 * k3.dTheta2 + k4.dTheta2);
    omega2 += (h / 6) * (k1.dOmega2 + 2 * k2.dOmega2 + 2 * k3.dOmega2 + k4.dOmega2);
  }

  state.theta1 = theta1;
  state.omega1 = omega1;
  state.theta2 = theta2;
  state.omega2 = omega2;

  const pos = getPendulumPositions(state);

  if (trailLength > 0) {
    state.trail1.push({ x: pos.x1, y: pos.y1, speed: pos.v1 });
    state.trail2.push({ x: pos.x2, y: pos.y2, speed: pos.v2 });
    if (state.trail1.length > trailLength) {
      state.trail1.splice(0, state.trail1.length - trailLength);
    }
    if (state.trail2.length > trailLength) {
      state.trail2.splice(0, state.trail2.length - trailLength);
    }
  } else {
    state.trail1.length = 0;
    state.trail2.length = 0;
  }

  return state;
}

export function getPendulumPositions(state: PendulumState): {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  v1: number;
  v2: number;
} {
  const x1 = state.l1 * Math.sin(state.theta1);
  const y1 = state.l1 * Math.cos(state.theta1);
  const x2 = x1 + state.l2 * Math.sin(state.theta2);
  const y2 = y1 + state.l2 * Math.cos(state.theta2);

  const vx1 = state.l1 * state.omega1 * Math.cos(state.theta1);
  const vy1 = -state.l1 * state.omega1 * Math.sin(state.theta1);
  const vx2 = vx1 + state.l2 * state.omega2 * Math.cos(state.theta2);
  const vy2 = vy1 - state.l2 * state.omega2 * Math.sin(state.theta2);

  return {
    x1,
    y1,
    x2,
    y2,
    v1: Math.hypot(vx1, vy1),
    v2: Math.hypot(vx2, vy2),
  };
}

export function hitTestPendulumBob(
  state: PendulumState,
  worldX: number,
  worldY: number,
  hitRadius: number = 28
): 'bob1' | 'bob2' | null {
  const { x1, y1, x2, y2 } = getPendulumPositions(state);
  const d2 = Math.hypot(worldX - x2, worldY - y2);
  if (d2 <= hitRadius) return 'bob2';
  const d1 = Math.hypot(worldX - x1, worldY - y1);
  if (d1 <= hitRadius) return 'bob1';
  return null;
}

export function dragPendulumBob(
  state: PendulumState,
  target: 'bob1' | 'bob2',
  worldX: number,
  worldY: number
): void {
  if (target === 'bob1') {
    state.theta1 = Math.atan2(worldX, worldY);
  } else {
    const x1 = state.l1 * Math.sin(state.theta1);
    const y1 = state.l1 * Math.cos(state.theta1);
    state.theta2 = Math.atan2(worldX - x1, worldY - y1);
  }
  state.omega1 = 0;
  state.omega2 = 0;
}
