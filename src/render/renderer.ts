import type { BoundaryMode } from '../lib/settings';
import type { ThemeDefinition } from '../lib/themes';
import { getPendulumPositions } from '../sim/pendulum';
import type {
  Body,
  GravityZone,
  PendulumState,
  SimParticle,
  TrailPoint,
  Vec2,
} from '../sim/types';
import type { CameraState, Viewport } from './canvas';

export interface SlingshotPreview {
  start: Vec2;
  current: Vec2;
  launchMass: number;
  launchRadius: number;
  predictedPath: Vec2[];
}

export interface RenderState {
  mode: 'nbody' | 'pendulum';
  bodies: Body[];
  pendulum: PendulumState;
  zones: GravityZone[];
  particles: SimParticle[];
  showGrid: boolean;
  slingshot: SlingshotPreview | null;
  draggingBob: 'bob1' | 'bob2' | null;
  theme: ThemeDefinition;
  camera: CameraState;
  is3D: boolean;
  glowEnabled: boolean;
  starCount: number;
  selectedBodyId: number | null;
  boundaryMode: BoundaryMode;
  halfW: number;
  halfH: number;
  shakeX: number;
  shakeY: number;
  timeSec: number;
}

interface Star {
  nx: number;
  ny: number;
  depth: number;
  size: number;
  alpha: number;
}

const STARFIELD: Star[] = Array.from({ length: 260 }, (_, i) => {
  const s1 = Math.sin(i * 12.9898) * 43758.5453;
  const s2 = Math.sin(i * 78.233) * 43758.5453;
  const s3 = Math.sin(i * 45.164) * 19384.213;
  return {
    nx: s1 - Math.floor(s1),
    ny: s2 - Math.floor(s2),
    depth: 0.25 + (s3 - Math.floor(s3)) * 0.75,
    size: 0.6 + ((i * 7) % 10) * 0.14,
    alpha: 0.25 + ((i * 13) % 10) * 0.065,
  };
});

function speedToColor(speed: number, alpha: number): string {
  const t = Math.min(1, speed / 360);
  const hue = t < 0.5 ? 195 + t * 150 : 270 + (t - 0.5) * 230;
  const normalizedHue = hue % 360;
  const lightness = 58 + t * 14;
  return `hsla(${normalizedHue.toFixed(0)}, 92%, ${lightness.toFixed(0)}%, ${alpha.toFixed(3)})`;
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return `rgba(56, 189, 248, ${alpha})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(3)})`;
}

function projectPoint(x: number, y: number, z: number, is3D: boolean): Vec2 {
  if (!is3D) return { x, y };
  return {
    x,
    y: y * 0.66 - z * 0.58,
  };
}

function drawBackdrop(
  ctx: CanvasRenderingContext2D,
  vp: Viewport,
  theme: ThemeDefinition,
  camera: CameraState,
  starCount: number,
  timeSec: number
): void {
  ctx.fillStyle = theme.bgHex;
  ctx.fillRect(0, 0, vp.width, vp.height);

  // Subtle radial glow
  const bgGrad = ctx.createRadialGradient(
    vp.width / 2,
    vp.height / 2,
    20,
    vp.width / 2,
    vp.height / 2,
    Math.max(vp.width, vp.height) * 0.72
  );
  bgGrad.addColorStop(0, theme.bgRadialInner);
  bgGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, vp.width, vp.height);

  // Nebula clouds
  const nebulaPositions = [
    { x: vp.width * 0.28, y: vp.height * 0.35, r: vp.width * 0.42 },
    { x: vp.width * 0.72, y: vp.height * 0.62, r: vp.width * 0.38 },
    { x: vp.width * 0.5, y: vp.height * 0.22, r: vp.width * 0.35 },
  ];
  for (let i = 0; i < 3; i++) {
    const n = nebulaPositions[i];
    const px = n.x + camera.panX * 0.08 * (i + 1);
    const py = n.y + camera.panY * 0.08 * (i + 1);
    const grad = ctx.createRadialGradient(px, py, 10, px, py, n.r);
    grad.addColorStop(0, theme.nebulaColors[i]);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, vp.width, vp.height);
  }

  // Parallax starfield
  ctx.fillStyle = theme.starTint;
  const count = Math.min(starCount, STARFIELD.length);
  for (let i = 0; i < count; i++) {
    const s = STARFIELD[i];
    const sx = ((s.nx * vp.width + camera.panX * s.depth * 0.25) % vp.width + vp.width) % vp.width;
    const sy = ((s.ny * vp.height + camera.panY * s.depth * 0.25) % vp.height + vp.height) % vp.height;
    const twinkle = 0.78 + 0.22 * Math.sin(timeSec * 1.8 + i);
    ctx.globalAlpha = s.alpha * twinkle;
    ctx.fillRect(sx, sy, s.size, s.size);
  }
  ctx.globalAlpha = 1;
}

function drawGridAndBounds(
  ctx: CanvasRenderingContext2D,
  state: RenderState
): void {
  const { showGrid, theme, boundaryMode, halfW, halfH, is3D } = state;

  if (showGrid) {
    const step = 64;
    ctx.save();
    ctx.strokeStyle = theme.gridColor;
    ctx.lineWidth = 1;
    ctx.beginPath();
    const limitX = Math.max(halfW * 2, 1200);
    const limitY = Math.max(halfH * 2, 900);
    for (let x = -Math.floor(limitX / step) * step; x <= limitX; x += step) {
      const p0 = projectPoint(x, -limitY, 0, is3D);
      const p1 = projectPoint(x, limitY, 0, is3D);
      ctx.moveTo(p0.x, p0.y);
      ctx.lineTo(p1.x, p1.y);
    }
    for (let y = -Math.floor(limitY / step) * step; y <= limitY; y += step) {
      const p0 = projectPoint(-limitX, y, 0, is3D);
      const p1 = projectPoint(limitX, y, 0, is3D);
      ctx.moveTo(p0.x, p0.y);
      ctx.lineTo(p1.x, p1.y);
    }
    ctx.stroke();
    ctx.restore();
  }

  if (boundaryMode !== 'open') {
    ctx.save();
    ctx.strokeStyle =
      boundaryMode === 'bounce'
        ? hexToRgba(theme.accentHex, 0.22)
        : hexToRgba(theme.secondaryHex, 0.24);
    ctx.lineWidth = 1.5;
    if (boundaryMode === 'wrap') ctx.setLineDash([8, 6]);
    const tl = projectPoint(-halfW, -halfH, 0, is3D);
    const tr = projectPoint(halfW, -halfH, 0, is3D);
    const br = projectPoint(halfW, halfH, 0, is3D);
    const bl = projectPoint(-halfW, halfH, 0, is3D);
    ctx.beginPath();
    ctx.moveTo(tl.x, tl.y);
    ctx.lineTo(tr.x, tr.y);
    ctx.lineTo(br.x, br.y);
    ctx.lineTo(bl.x, bl.y);
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
  }
}

function drawTrail(
  ctx: CanvasRenderingContext2D,
  trail: TrailPoint[],
  baseColor?: string,
  is3D = false
): void {
  if (trail.length < 2) return;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  for (let i = 1; i < trail.length; i++) {
    const p0 = projectPoint(trail[i - 1].x, trail[i - 1].y, 0, is3D);
    const p1 = projectPoint(trail[i].x, trail[i].y, 0, is3D);
    const progress = i / trail.length;
    const alpha = progress * progress * 0.78;
    ctx.strokeStyle = baseColor
      ? hexToRgba(baseColor, alpha)
      : speedToColor(trail[i].speed, alpha);
    ctx.lineWidth = 0.8 + progress * 2.2;
    ctx.beginPath();
    ctx.moveTo(p0.x, p0.y);
    ctx.lineTo(p1.x, p1.y);
    ctx.stroke();
  }
  ctx.restore();
}

function drawBodyVisual(
  ctx: CanvasRenderingContext2D,
  body: Body,
  state: RenderState
): void {
  const pos = projectPoint(body.x, body.y, body.z ?? 0, state.is3D);
  const { x, y } = pos;
  const r = body.radius;
  const type = body.bodyType ?? 'planet';

  if (state.is3D) {
    // Ground plane shadow marker for 3D depth clarity
    const shadow = projectPoint(body.x, body.y, 0, true);
    ctx.save();
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(shadow.x, shadow.y);
    ctx.lineTo(x, y);
    ctx.stroke();
    ctx.restore();
  }

  if (type === 'black_hole') {
    // Gravitational lensing halo + swirling accretion disk
    const outer = Math.max(r * 4.4, 34);
    const diskGrad = ctx.createRadialGradient(x, y, r * 0.85, x, y, outer);
    diskGrad.addColorStop(0, 'rgba(255, 255, 255, 0.9)');
    diskGrad.addColorStop(0.16, 'rgba(251, 146, 60, 0.78)');
    diskGrad.addColorStop(0.42, 'rgba(168, 85, 247, 0.35)');
    diskGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');

    ctx.save();
    ctx.fillStyle = diskGrad;
    ctx.beginPath();
    ctx.arc(x, y, outer, 0, Math.PI * 2);
    ctx.fill();

    // Tilted accretion ring
    ctx.translate(x, y);
    ctx.rotate(state.timeSec * 0.6);
    ctx.scale(1.6, 0.42);
    ctx.strokeStyle = 'rgba(253, 186, 116, 0.65)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.45, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Event horizon
    ctx.fillStyle = '#02040a';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.stroke();
  } else if (type === 'neutron_star') {
    // Rotating pulsar beams
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(state.timeSec * 7.5);
    const beamGrad = ctx.createLinearGradient(-r * 7, 0, r * 7, 0);
    beamGrad.addColorStop(0, 'rgba(56, 189, 248, 0)');
    beamGrad.addColorStop(0.5, 'rgba(224, 242, 254, 0.85)');
    beamGrad.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.strokeStyle = beamGrad;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-r * 7, 0);
    ctx.lineTo(r * 7, 0);
    ctx.stroke();
    ctx.restore();

    drawGlowCircle(ctx, x, y, r, '#e0f2fe', 4.5, state.glowEnabled);
  } else {
    // Heat tint if superheated
    const temp = body.temperature ?? 290;
    const renderColor =
      temp > 2200 && type !== 'star' ? '#fb923c' : body.color;
    const glowMult = type === 'star' ? 4.4 : 2.8;
    drawGlowCircle(ctx, x, y, r, renderColor, glowMult, state.glowEnabled);

    // Subtle planetary ring on gas giants
    if ((type === 'planet' || type === 'rogue_planet') && body.mass >= 28) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(-0.35);
      ctx.scale(1, 0.32);
      ctx.strokeStyle = hexToRgba(renderColor, 0.45);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.65, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Comet icy tail
    if (type === 'comet') {
      const speed = Math.hypot(body.vx, body.vy);
      if (speed > 5) {
        const nx = -body.vx / speed;
        const ny = -body.vy / speed;
        const tailLen = Math.min(60, speed * 0.25);
        const tailGrad = ctx.createLinearGradient(x, y, x + nx * tailLen, y + ny * tailLen);
        tailGrad.addColorStop(0, 'rgba(103, 232, 249, 0.7)');
        tailGrad.addColorStop(1, 'rgba(103, 232, 249, 0)');
        ctx.strokeStyle = tailGrad;
        ctx.lineWidth = r * 1.5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + nx * tailLen, y + ny * tailLen);
        ctx.stroke();
      }
    }
  }

  // Frozen crystal outline
  if (body.frozen) {
    ctx.strokeStyle = '#bae6fd';
    ctx.lineWidth = 2;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.arc(x, y, r + 4, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Selection reticle
  if (state.selectedBodyId === body.id) {
    ctx.strokeStyle = state.theme.accentHex;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(x, y, r + 7, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawGlowCircle(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  color: string,
  glowMultiplier: number,
  glowEnabled: boolean
): void {
  if (glowEnabled) {
    const glowRadius = Math.max(radius * glowMultiplier, 12);
    const grad = ctx.createRadialGradient(x, y, radius * 0.15, x, y, glowRadius);
    grad.addColorStop(0, hexToRgba(color, 0.58));
    grad.addColorStop(0.45, hexToRgba(color, 0.18));
    grad.addColorStop(1, hexToRgba(color, 0));

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, glowRadius, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = 'rgba(255, 255, 255, 0.42)';
  ctx.beginPath();
  ctx.arc(
    x - radius * 0.28,
    y - radius * 0.28,
    Math.max(1, radius * 0.28),
    0,
    Math.PI * 2
  );
  ctx.fill();
}

function drawGravityZones(ctx: CanvasRenderingContext2D, zones: GravityZone[], is3D: boolean, timeSec: number): void {
  for (const z of zones) {
    const p = projectPoint(z.x, z.y, 0, is3D);
    const color = z.reverse ? '#fb7185' : '#38bdf8';
    const pulse = 0.85 + 0.15 * Math.sin(timeSec * 4 + z.id);
    const r = z.radius * pulse;
    const grad = ctx.createRadialGradient(p.x, p.y, 4, p.x, p.y, r);
    grad.addColorStop(0, hexToRgba(color, 0.28));
    grad.addColorStop(1, hexToRgba(color, 0));

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = hexToRgba(color, 0.45);
    ctx.lineWidth = 1.5;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.arc(p.x, p.y, z.radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
}

function drawParticles(ctx: CanvasRenderingContext2D, particles: SimParticle[], is3D: boolean): void {
  for (const pt of particles) {
    const p = projectPoint(pt.x, pt.y, 0, is3D);
    ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
    ctx.fillStyle = pt.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, pt.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawSlingshot(ctx: CanvasRenderingContext2D, preview: SlingshotPreview, is3D: boolean): void {
  const start = projectPoint(preview.start.x, preview.start.y, 0, is3D);
  const current = projectPoint(preview.current.x, preview.current.y, 0, is3D);

  if (preview.predictedPath.length > 0) {
    ctx.save();
    for (let i = 0; i < preview.predictedPath.length; i += 2) {
      const pt = projectPoint(preview.predictedPath[i].x, preview.predictedPath[i].y, 0, is3D);
      const alpha = (1 - i / preview.predictedPath.length) * 0.65;
      ctx.fillStyle = `rgba(56, 189, 248, ${alpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  const dx = start.x - current.x;
  const dy = start.y - current.y;
  const len = Math.hypot(dx, dy);

  ctx.save();
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
  ctx.setLineDash([4, 4]);
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(start.x, start.y);
  ctx.lineTo(current.x, current.y);
  ctx.stroke();
  ctx.setLineDash([]);

  if (len > 4) {
    const tipX = start.x + dx;
    const tipY = start.y + dy;
    const angle = Math.atan2(dy, dx);
    const headLen = 10;

    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(start.x, start.y);
    ctx.lineTo(tipX, tipY);
    ctx.stroke();

    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.moveTo(tipX, tipY);
    ctx.lineTo(
      tipX - headLen * Math.cos(angle - Math.PI / 6),
      tipY - headLen * Math.sin(angle - Math.PI / 6)
    );
    ctx.lineTo(
      tipX - headLen * Math.cos(angle + Math.PI / 6),
      tipY - headLen * Math.sin(angle + Math.PI / 6)
    );
    ctx.closePath();
    ctx.fill();
  }

  ctx.strokeStyle = 'rgba(56, 189, 248, 0.85)';
  ctx.fillStyle = 'rgba(56, 189, 248, 0.25)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(start.x, start.y, preview.launchRadius, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

export function renderFrame(
  ctx: CanvasRenderingContext2D,
  vp: Viewport,
  state: RenderState
): void {
  drawBackdrop(ctx, vp, state.theme, state.camera, state.starCount, state.timeSec);

  const effScale = vp.scale * state.camera.zoom;
  ctx.save();
  ctx.translate(vp.width / 2 + state.shakeX, vp.height / 2 + state.shakeY);
  ctx.scale(effScale, effScale);
  ctx.translate(state.camera.panX, state.camera.panY);

  drawGridAndBounds(ctx, state);

  if (state.mode === 'nbody') {
    drawGravityZones(ctx, state.zones, state.is3D, state.timeSec);

    for (const body of state.bodies) {
      drawTrail(ctx, body.trail, body.color, state.is3D);
    }

    const sorted = state.is3D
      ? state.bodies.slice().sort((a, b) => a.y - b.y)
      : state.bodies;

    for (const body of sorted) {
      drawBodyVisual(ctx, body, state);
    }

    drawParticles(ctx, state.particles, state.is3D);

    if (state.slingshot) {
      drawSlingshot(ctx, state.slingshot, state.is3D);
    }
  } else {
    const { pendulum, draggingBob } = state;
    const { x1, y1, x2, y2 } = getPendulumPositions(pendulum);

    drawTrail(ctx, pendulum.trail1);
    drawTrail(ctx, pendulum.trail2);

    ctx.strokeStyle = 'rgba(226, 232, 240, 0.72)';
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    ctx.fillStyle = '#94a3b8';
    ctx.beginPath();
    ctx.arc(0, 0, 5, 0, Math.PI * 2);
    ctx.fill();

    const r1 = 8 + Math.cbrt(pendulum.m1) * 2.2;
    const r2 = 8 + Math.cbrt(pendulum.m2) * 2.2;
    drawGlowCircle(
      ctx,
      x1,
      y1,
      r1,
      draggingBob === 'bob1' ? '#fde047' : '#38bdf8',
      3.0,
      state.glowEnabled
    );
    drawGlowCircle(
      ctx,
      x2,
      y2,
      r2,
      draggingBob === 'bob2' ? '#fde047' : '#f472b6',
      3.4,
      state.glowEnabled
    );
  }

  ctx.restore();

  if (state.theme.scanlines) {
    ctx.save();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.14)';
    for (let y = 0; y < vp.height; y += 3) {
      ctx.fillRect(0, y, vp.width, 1);
    }
    ctx.restore();
  }
}
