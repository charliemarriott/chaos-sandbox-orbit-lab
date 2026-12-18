export type SimMode = 'nbody' | 'pendulum';

export type BodyType =
  | 'planet'
  | 'moon'
  | 'asteroid'
  | 'comet'
  | 'star'
  | 'black_hole'
  | 'neutron_star'
  | 'rogue_planet';

export interface Vec2 {
  x: number;
  y: number;
}

export interface TrailPoint {
  x: number;
  y: number;
  speed: number;
}

export interface Body {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  ax: number;
  ay: number;
  z?: number;
  vz?: number;
  mass: number;
  radius: number;
  color: string;
  bodyType?: BodyType;
  temperature?: number;
  frozen?: boolean;
  name?: string;
  /** True once the player has touched this body (spawned, grabbed, disaster, or hit by a touched body). */
  player?: boolean;
  trail: TrailPoint[];
}

export interface GravityZone {
  id: number;
  x: number;
  y: number;
  radius: number;
  strength: number;
  reverse: boolean;
  life?: number; // undefined = permanent placeable zone
}

export interface SimParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
}

export interface PendulumState {
  theta1: number;
  omega1: number;
  theta2: number;
  omega2: number;
  l1: number;
  l2: number;
  m1: number;
  m2: number;
  trail1: TrailPoint[];
  trail2: TrailPoint[];
}

export interface SimConfig {
  mode: SimMode;
  gravity: number;
  timeScale: number;
  trailLength: number;
  showGrid: boolean;
  showHud: boolean;
  launchMass: number;
  spawnType: BodyType;
  chaosLevel: number;
  is3D: boolean;
  presetId: string;
}

export type SerializedBody = Pick<
  Body,
  'x' | 'y' | 'vx' | 'vy' | 'mass' | 'radius' | 'color' | 'bodyType' | 'temperature' | 'frozen' | 'name'
>;

export type SerializedPendulum = Pick<
  PendulumState,
  'theta1' | 'omega1' | 'theta2' | 'omega2' | 'l1' | 'l2' | 'm1' | 'm2'
>;

export interface ChallengeInfo {
  score: number;
  rank: string;
  mode: 'round' | 'endless' | 'daily';
  presetName: string;
  by?: string;
  date: string;
}

export interface SandboxSnapshot {
  version: 1;
  title?: string;
  /** Present when the snapshot is a "beat my score" challenge link. */
  challenge?: ChallengeInfo;
  mode: SimMode;
  config: SimConfig;
  bodies?: SerializedBody[];
  pendulum?: SerializedPendulum;
}

export interface PresetDefinition {
  id: string;
  name: string;
  mode: SimMode;
  description: string;
  gravity?: number;
  createBodies?: () => Body[];
  createPendulum?: () => PendulumState;
}
