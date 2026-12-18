import './style.css';
import { SoundEngine } from './audio/sound';
import { ProgressTracker } from './lib/achievements';
import { CanvasRecorder, captureScreenshot } from './lib/recorder';
import {
  getQualityCaps,
  loadSettings,
  saveSettings,
  type AppSettings,
} from './lib/settings';
import { ChaosScorer, ENERGY_PER_MT, type RunSummary, type ScoreMode } from './lib/scoring';
import {
  bestFor,
  getPlayerName,
  renameEntry,
  saveEntry,
  setPlayerName,
  type SaveResult,
} from './lib/scoreStore';
import { renderShareCard, shareOrDownloadCard } from './lib/shareCard';
import { decodeSnapshotFromHash, encodeSnapshotToHash } from './lib/storage';
import {
  MAX_GLOBAL_SCORE,
  isSupabaseConfigured,
  loadSandboxFromSupabase,
  submitGlobalScore,
} from './lib/supabase';
import { applyThemeCssVars, THEMES } from './lib/themes';
import { CanvasManager } from './render/canvas';
import { renderFrame, type SlingshotPreview } from './render/renderer';
import { BASE_G, predictTrajectory, radiusFromMass } from './sim/nbody';
import {
  BODY_CATALOG,
  analyzeOrbitStability,
  createGravityZone,
  createTypedBody,
  inspectBody,
  spawnParticles,
  stepOrbitSimulation,
  triggerPlanetKiller,
  triggerRogueStar,
  triggerSolarFlare,
  triggerSupernova,
} from './sim/orbitLab';
import { dragPendulumBob, hitTestPendulumBob, stepPendulum } from './sim/pendulum';
import { createDailyUniverse, DAILY_ARENA, dailyKey } from './sim/daily';
import {
  createRandomUniverse,
  getPresetById,
  spawnBinarySystem,
  spawnTrinarySystem,
} from './sim/presets';
import type {
  Body,
  ChallengeInfo,
  GravityZone,
  PendulumState,
  SandboxSnapshot,
  SimConfig,
  SimMode,
  SimParticle,
  Vec2,
} from './sim/types';
import { ControlsView, type GlobalUiState } from './ui/controls';
import { HudView, type InspectorData } from './ui/hud';
import type { OrbitTool } from './ui/orbitPanel';
import { SettingsHelpModal } from './ui/settingsModal';
import { ScoreHud } from './ui/scoreHud';
import { ScoreModal } from './ui/scoreModal';
import { ShareModal } from './ui/shareModal';

const SLINGSHOT_VELOCITY_SCALE = 1.65;

const canvasEl = document.getElementById('sim-canvas') as HTMLCanvasElement;
const hudRoot = document.getElementById('hud-root') as HTMLElement;
const uiRoot = document.getElementById('ui-root') as HTMLElement;
const modalRoot = document.getElementById('modal-root') as HTMLElement;

const canvasMgr = new CanvasManager(canvasEl);
const sound = new SoundEngine();
const progress = new ProgressTracker();
const recorder = new CanvasRecorder();

let settings: AppSettings = loadSettings();
applyThemeCssVars(settings.theme);
sound.setConfig(settings.soundEnabled, settings.volume, settings.ambientMusic);

let timelapse = false;
let shakeIntensity = 0;

let orbitConfig: SimConfig = {
  mode: 'nbody',
  gravity: 1.0,
  timeScale: 1.0,
  trailLength: 110,
  showGrid: true,
  showHud: true,
  launchMass: 18,
  spawnType: 'planet',
  chaosLevel: 0,
  is3D: false,
  presetId: 'binary-star',
};

let orbitPaused = false;
let rewinding = false;
let orbitTool: OrbitTool = 'slingshot';
let bodies: Body[] = [];
let zones: GravityZone[] = [];
let orbitParticles: SimParticle[] = [];
let pendulum: PendulumState = getPresetById('chaotic-pendulum').createPendulum!();
let selectedBodyId: number | null = null;
let recentOrbitEvents = 0;

const rewindBuffer: Body[][] = [];
const undoStack: SandboxSnapshot[] = [];
const redoStack: SandboxSnapshot[] = [];

// ---------------------------------------------------------------------------
// Chaos Score state
// ---------------------------------------------------------------------------
const scorer = new ChaosScorer(settings.scoreMode);
const appRoot = document.getElementById('app') as HTMLElement;
let dailyActive = false;
let runStartSnapshot: SandboxSnapshot | null = null;
let activeChallenge: ChallengeInfo | null = null;
let challengeSnapshot: SandboxSnapshot | null = null;
let finishHandled = false;
let finishShot: HTMLCanvasElement | null = null;
let lastSummary: RunSummary | null = null;
let lastSave: SaveResult | null = null;
let lastPresetName = '';
let lastDailyKey = dailyKey();
let globalSubmitted = false;
let lastMultSeen = 1;
let currentBest: number | null = null;
let lastStability: 'Stable' | 'Chaotic' | 'Falling Apart' = 'Stable';

let activePointerId: number | null = null;
let slingshotStart: Vec2 | null = null;
let slingshotCurrent: Vec2 | null = null;
let draggingBob: 'bob1' | 'bob2' | null = null;
let grabbedOrbitBodyId: number | null = null;
let lastPanClient: Vec2 | null = null;
let pointerMovedDist = 0;

function pushUndoSnapshot(): void {
  undoStack.push(buildSnapshot());
  if (undoStack.length > 25) undoStack.shift();
  redoStack.length = 0;
}

function cloneBodiesLight(list: Body[]): Body[] {
  return list.map((b) => ({
    ...b,
    trail: b.trail.slice(-30),
  }));
}

function applyPreset(presetId: string): void {
  dailyActive = false;
  activeChallenge = null;
  challengeSnapshot = null;
  const preset = getPresetById(presetId);
  orbitConfig.presetId = preset.id;
  orbitConfig.mode = preset.mode;
  if (preset.gravity !== undefined) orbitConfig.gravity = preset.gravity;
  zones = [];
  orbitParticles = [];
  selectedBodyId = null;
  canvasMgr.camera.followBodyId = null;
  rewindBuffer.length = 0;

  if (preset.mode === 'nbody' && preset.createBodies) {
    bodies = preset.createBodies();
  } else if (preset.mode === 'pendulum' && preset.createPendulum) {
    pendulum = preset.createPendulum();
  }
  progress.log(`Loaded preset: ${preset.name}`);
  startRun();
}

// ---------------------------------------------------------------------------
// Chaos Score run management
// ---------------------------------------------------------------------------

function currentScoreMode(): ScoreMode {
  return dailyActive ? 'daily' : settings.scoreMode;
}

function currentBoundary(): AppSettings['boundaryMode'] {
  return dailyActive ? 'bounce' : settings.boundaryMode;
}

function currentHalfExtents(): { halfW: number; halfH: number } {
  return dailyActive ? DAILY_ARENA : canvasMgr.getWorldHalfExtents();
}

function currentPresetInfo(): { id: string; name: string } {
  if (dailyActive) return { id: 'daily', name: `Daily ${dailyKey()}` };
  const preset = getPresetById(orbitConfig.presetId);
  return { id: preset.id, name: preset.name };
}

function refreshBest(): void {
  const info = currentPresetInfo();
  currentBest = bestFor(scorer.mode, info.id, dailyKey());
}

/** Bank an in-progress endless run so resetting does not lose a good score. */
function bankEndlessRun(): void {
  if (scorer.mode !== 'endless' || scorer.state !== 'running' || scorer.assisted) return;
  const summary = scorer.summary();
  if (summary.total <= 0) return;
  const info = currentPresetInfo();
  saveEntry({
    score: summary.total,
    mode: 'endless',
    presetId: info.id,
    presetName: info.name,
    rank: summary.rank,
    date: new Date().toISOString(),
    name: getPlayerName() || 'Anonymous',
    biggestImpact: summary.biggestImpact,
    collisions: summary.collisions,
    breakdown: {
      destruction: summary.destruction,
      energy: summary.energy,
      chaos: summary.chaos,
      survival: summary.survival,
    },
  });
  progress.log(`Endless run banked: ${summary.total.toLocaleString('en-GB')} points`);
}

function startRun(): void {
  bankEndlessRun();
  scorer.reset(currentScoreMode());
  finishHandled = false;
  finishShot = null;
  lastSummary = null;
  lastSave = null;
  globalSubmitted = false;
  lastMultSeen = 1;
  scoreHud.resetDisplay();
  runStartSnapshot = buildSnapshot();
  refreshBest();
}

/** Called on the first real player action. Arms a ready round. */
function armScoring(): void {
  if (orbitConfig.mode === 'nbody') scorer.start();
}

function markNear(x: number, y: number, r: number): void {
  for (const b of bodies) {
    if (Math.hypot(b.x - x, b.y - y) <= r + b.radius) b.player = true;
  }
}

function markAllPlayer(): void {
  for (const b of bodies) b.player = true;
}

function markNewPlayer(before: Set<number>): void {
  for (const b of bodies) if (!before.has(b.id)) b.player = true;
}

/** Undo, redo and rewind make a run assisted. Rounds block them entirely. */
function allowAssist(what: string): boolean {
  if (scorer.state !== 'running') return true;
  if (scorer.mode === 'endless') {
    scorer.assisted = true;
    return true;
  }
  progress.log(`${what} is disabled during a scored run. Press Restart to try again.`, 'warn');
  return false;
}

function resetCurrent(): void {
  if (dailyActive) startDaily();
  else if (activeChallenge && challengeSnapshot) {
    const challenge = activeChallenge;
    const snap = challengeSnapshot;
    loadSnapshot(snap);
    activeChallenge = challenge;
    challengeSnapshot = snap;
    startRun();
  } else applyPreset(orbitConfig.presetId);
}

function startDaily(): void {
  dailyActive = true;
  activeChallenge = null;
  challengeSnapshot = null;
  const key = dailyKey();
  lastDailyKey = key;
  orbitConfig = {
    ...orbitConfig,
    mode: 'nbody',
    gravity: 1,
    chaosLevel: 0,
    timeScale: 1,
  };
  timelapse = false;
  orbitPaused = false;
  rewinding = false;
  zones = [];
  orbitParticles = [];
  selectedBodyId = null;
  rewindBuffer.length = 0;
  bodies = createDailyUniverse(key);
  const vp = canvasMgr.viewport;
  canvasMgr.resetCamera();
  // On wide screens keep the arena clear of the control panel on the right.
  const panelPx = vp.width >= 1024 ? 300 : 0;
  canvasMgr.camera.zoom = Math.min(
    ((vp.width - panelPx) / (2 * DAILY_ARENA.halfW * 1.08)) / vp.scale,
    (vp.height / (2 * DAILY_ARENA.halfH * 1.08)) / vp.scale
  );
  canvasMgr.camera.panX = -(panelPx / 2) / canvasMgr.getEffectiveScale();
  startRun();
  progress.log(`Daily challenge ${key} loaded. Same universe for everyone today.`, 'epic');
  syncUi();
}

function setScoreMode(mode: ScoreMode): void {
  sound.play('click');
  if (mode === 'daily') {
    if (!dailyActive) startDaily();
    return;
  }
  const wasDaily = dailyActive;
  settings = { ...settings, scoreMode: mode };
  saveSettings(settings);
  if (wasDaily) {
    applyPreset(orbitConfig.presetId);
  } else {
    startRun();
  }
  syncUi();
}

function primaryScoreAction(): void {
  if (orbitConfig.mode !== 'nbody') return;
  sound.unlock();
  if (scorer.state === 'ready') {
    scorer.start();
    progress.log('Run started. Make some chaos.');
  } else if (scorer.state === 'running') {
    if (scorer.mode === 'endless') scorer.finish();
    else {
      resetCurrent();
      syncUi();
    }
  } else {
    resetCurrent();
    syncUi();
  }
}

function endRunNow(): void {
  if (scorer.state === 'running' && orbitConfig.mode === 'nbody') scorer.finish();
}

function runName(): string {
  return getPlayerName() || 'Anonymous';
}

function handleFinish(): void {
  finishHandled = true;
  const summary = scorer.summary();
  lastSummary = summary;
  const info = currentPresetInfo();
  lastPresetName = info.name;
  lastDailyKey = dailyKey();

  // Keep a darkened still of the final moment for the share card.
  try {
    const shot = document.createElement('canvas');
    shot.width = canvasEl.width;
    shot.height = canvasEl.height;
    shot.getContext('2d')?.drawImage(canvasEl, 0, 0);
    finishShot = shot;
  } catch {
    finishShot = null;
  }

  lastSave = null;
  const ranked = !scorer.assisted && summary.total > 0;
  if (ranked) {
    lastSave = saveEntry({
      score: summary.total,
      mode: summary.mode,
      presetId: info.id,
      presetName: info.name,
      rank: summary.rank,
      date: new Date().toISOString(),
      dailyKey: summary.mode === 'daily' ? lastDailyKey : undefined,
      name: runName(),
      biggestImpact: summary.biggestImpact,
      collisions: summary.collisions,
      breakdown: {
        destruction: summary.destruction,
        energy: summary.energy,
        chaos: summary.chaos,
        survival: summary.survival,
      },
    });
    refreshBest();
  }

  sound.play('fanfare');
  progress.log(`Run complete: ${summary.total.toLocaleString('en-GB')} points, ${summary.rank} rank`, 'epic');
  if (ranked) {
    if (summary.total >= 1000) progress.unlock('first-score');
    if (summary.peakMultiplier >= 6) progress.unlock('combo-max');
    if (summary.biggestImpact >= 10 * ENERGY_PER_MT) progress.unlock('big-bang');
    if (summary.bestChain >= 10) progress.unlock('chain-10');
    if (summary.rank === 'Gold' || summary.rank === 'Cosmic') progress.unlock('rank-gold');
    if (summary.rank === 'Cosmic') progress.unlock('rank-cosmic');
    if (summary.mode === 'daily') progress.unlock('daily-done');
  }
  showSummaryModal();
}

function showSummaryModal(): void {
  if (!lastSummary) return;
  const canSubmitGlobal =
    isSupabaseConfigured &&
    !scorer.assisted &&
    lastSummary.mode !== 'endless' &&
    lastSummary.total > 0 &&
    lastSummary.total <= MAX_GLOBAL_SCORE &&
    !globalSubmitted;
  scoreModal.showSummary({
    summary: lastSummary,
    presetName: lastPresetName,
    dailyKey: lastDailyKey,
    save: lastSave,
    assisted: scorer.assisted,
    challenge: activeChallenge,
    name: getPlayerName(),
    canSubmitGlobal,
  });
}

function buildChallengeUrl(name: string): string | null {
  if (!lastSummary || !runStartSnapshot) return null;
  const challenge: ChallengeInfo = {
    score: lastSummary.total,
    rank: lastSummary.rank,
    mode: lastSummary.mode,
    presetName: lastPresetName,
    date: new Date().toISOString(),
    by: name.trim() ? name.trim().slice(0, 20) : undefined,
  };
  const snap: SandboxSnapshot = { ...runStartSnapshot, challenge };
  return `${window.location.origin}${window.location.pathname}${encodeSnapshotToHash(snap)}`;
}

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch {
      ok = false;
    }
    ta.remove();
    return ok;
  }
}

function beginChallenge(c: ChallengeInfo, snap: SandboxSnapshot): void {
  dailyActive = false;
  const mode: 'round' | 'endless' = c.mode === 'endless' ? 'endless' : 'round';
  settings = { ...settings, scoreMode: mode };
  const clean: SandboxSnapshot = { ...snap };
  delete clean.challenge;
  startRun();
  activeChallenge = c;
  challengeSnapshot = clean;
  const by = c.by ? `${c.by}'s` : 'a friend\'s';
  progress.log(`Challenge accepted: beat ${by} ${c.score.toLocaleString('en-GB')} (${c.rank})`, 'epic');
}

function buildSnapshot(): SandboxSnapshot {
  return {
    version: 1,
    mode: orbitConfig.mode,
    config: { ...orbitConfig },
    bodies:
      orbitConfig.mode === 'nbody'
        ? bodies.map((b) => ({
            x: b.x,
            y: b.y,
            vx: b.vx,
            vy: b.vy,
            mass: b.mass,
            radius: b.radius,
            color: b.color,
            bodyType: b.bodyType,
            temperature: b.temperature,
            frozen: b.frozen,
            name: b.name,
          }))
        : undefined,
    pendulum:
      orbitConfig.mode === 'pendulum'
        ? {
            theta1: pendulum.theta1,
            omega1: pendulum.omega1,
            theta2: pendulum.theta2,
            omega2: pendulum.omega2,
            l1: pendulum.l1,
            l2: pendulum.l2,
            m1: pendulum.m1,
            m2: pendulum.m2,
          }
        : undefined,
  };
}

function loadSnapshot(snap: SandboxSnapshot): void {
  orbitConfig = { ...orbitConfig, ...snap.config, mode: snap.mode };
  zones = [];
  orbitParticles = [];
  selectedBodyId = null;

  if (snap.mode === 'nbody' && Array.isArray(snap.bodies)) {
    bodies = snap.bodies.map((b) =>
      createTypedBody({
        x: b.x,
        y: b.y,
        vx: b.vx,
        vy: b.vy,
        mass: b.mass,
        bodyType: b.bodyType ?? 'planet',
        color: b.color,
        name: b.name,
      })
    );
  } else if (snap.mode === 'pendulum' && snap.pendulum) {
    pendulum = { ...snap.pendulum, trail1: [], trail2: [] };
  }
  syncUi();
}

function triggerEasterEgg(reason: string): void {
  progress.unlock('easter-egg');
  progress.log(`Easter egg triggered (${reason})! Rainbow Nyan-Comets spawned!`, 'epic');
  const colors = ['#f43f5e', '#fb923c', '#facc15', '#4ade80', '#38bdf8', '#a855f7'];
  colors.forEach((c, idx) => {
    bodies.push(
      createTypedBody({
        x: -180 + idx * 55,
        y: -120 + idx * 35,
        vx: 140,
        vy: -55 + idx * 15,
        mass: 6,
        bodyType: 'comet',
        color: c,
        name: `Prism Comet ${idx + 1}`,
        player: true,
      })
    );
  });
  shakeIntensity = 10;
  sound.play('chaos');
}

function handleOrbitDisaster(
  kind: 'supernova' | 'blackhole' | 'roguestar' | 'asteroid' | 'flare' | 'chaos'
): void {
  sound.unlock();
  pushUndoSnapshot();
  armScoring();
  const caps = getQualityCaps(settings.quality);
  const { halfW, halfH } = currentHalfExtents();
  const idsBefore = new Set(bodies.map((b) => b.id));

  let actual = kind;
  if (kind === 'chaos') {
    progress.unlock('chaos-button');
    const choices = ['supernova', 'blackhole', 'roguestar', 'asteroid', 'flare'] as const;
    actual = choices[Math.floor(Math.random() * choices.length)];
    sound.play('chaos');
  }

  if (actual === 'supernova') {
    const res = triggerSupernova(bodies, orbitParticles, caps.maxBodies, caps.maxParticles);
    bodies = res.bodies;
    markAllPlayer();
    if (res.wasStar) {
      scorer.addDisaster('Supernova', 1200, res.x ?? 0, res.y ?? 0, { supernova: true, starKilled: true });
    }
    shakeIntensity = Math.max(shakeIntensity, res.shake);
    progress.log(res.message, 'epic');
    progress.unlock('supernova');
    sound.play('explode');
  } else if (actual === 'blackhole') {
    bodies.push(
      createTypedBody({
        x: (Math.random() - 0.5) * halfW * 0.7,
        y: (Math.random() - 0.5) * halfH * 0.7,
        vx: (Math.random() - 0.5) * 30,
        vy: (Math.random() - 0.5) * 30,
        bodyType: 'black_hole',
      })
    );
    markNewPlayer(idsBefore);
    const hole = bodies[bodies.length - 1];
    if (hole) scorer.addDisaster('Black hole', 300, hole.x, hole.y);
    progress.log('A rogue Black Hole tore open in space!', 'warn');
    shakeIntensity = Math.max(shakeIntensity, 9);
    sound.play('blackhole');
  } else if (actual === 'roguestar') {
    const msg = triggerRogueStar(bodies, halfW, halfH);
    markNewPlayer(idsBefore);
    const rogue = bodies.find((b) => !idsBefore.has(b.id));
    if (rogue) scorer.addDisaster('Rogue star', 250, rogue.x, rogue.y);
    progress.log(msg, 'warn');
    shakeIntensity = Math.max(shakeIntensity, 7);
    sound.play('launch');
  } else if (actual === 'asteroid') {
    const msg = triggerPlanetKiller(bodies, halfW, halfH);
    markNewPlayer(idsBefore);
    progress.log(msg, 'warn');
    sound.play('launch');
  } else if (actual === 'flare') {
    const msg = triggerSolarFlare(bodies, orbitParticles, caps.maxParticles);
    markAllPlayer();
    const heaviest = bodies.reduce<Body | null>((best, b) => (!best || b.mass > best.mass ? b : best), null);
    if (heaviest) scorer.addDisaster('Solar flare', 150, heaviest.x, heaviest.y);
    progress.log(msg, 'epic');
    shakeIntensity = Math.max(shakeIntensity, 8);
    sound.play('explode');
  }
  syncUi();
}

const hud = new HudView(hudRoot, {
  onCloseInspector: () => {
    selectedBodyId = null;
  },
  onInspectorAction: (bodyId, action) => {
    const idx = bodies.findIndex((b) => b.id === bodyId);
    if (idx === -1) return;
    const b = bodies[idx];
    sound.play('click');
    if (action !== 'follow') {
      b.player = true;
      armScoring();
    }
    if (action === 'freeze') {
      b.frozen = !b.frozen;
      if (b.frozen) {
        b.vx = 0;
        b.vy = 0;
      }
    } else if (action === 'mass_up') {
      b.mass *= 2;
      b.radius = radiusFromMass(b.mass);
    } else if (action === 'mass_down') {
      b.mass = Math.max(0.5, b.mass * 0.5);
      b.radius = radiusFromMass(b.mass);
    } else if (action === 'size_up') {
      b.radius = Math.min(60, b.radius * 1.25);
    } else if (action === 'size_down') {
      b.radius = Math.max(2, b.radius * 0.8);
    } else if (action === 'follow') {
      canvasMgr.camera.followBodyId =
        canvasMgr.camera.followBodyId === b.id ? null : b.id;
    } else if (action === 'delete') {
      bodies.splice(idx, 1);
      selectedBodyId = null;
      if (canvasMgr.camera.followBodyId === b.id) {
        canvasMgr.camera.followBodyId = null;
      }
    }
  },
});

progress.onUnlock((ach) => hud.showToast(ach));

const settingsModal = new SettingsHelpModal(modalRoot, settings, (partial) => {
  settings = { ...settings, ...partial };
  saveSettings(settings);
  applyThemeCssVars(settings.theme);
  sound.setConfig(settings.soundEnabled, settings.volume, settings.ambientMusic);
  syncUi();
});

const shareModal = new ShareModal(modalRoot, {
  getSnapshot: buildSnapshot,
  onLoadSnapshot: (snap) => {
    loadSnapshot(snap);
    dailyActive = false;
    activeChallenge = null;
    challengeSnapshot = null;
    startRun();
  },
  onEasterEgg: triggerEasterEgg,
});

const scoreHud = new ScoreHud(appRoot, {
  onModeChange: setScoreMode,
  onPrimary: primaryScoreAction,
  onLeaderboard: () => scoreModal.showLeaderboard(scorer.mode, dailyKey()),
  onHelp: () => scoreModal.showHelp(),
});

const scoreModal = new ScoreModal(appRoot, {
  onPlayAgain: () => {
    resetCurrent();
    syncUi();
  },
  onNameChange: (name) => {
    setPlayerName(name);
    if (lastSave) renameEntry(lastSave.entry.id, name);
  },
  onShareImage: async (name) => {
    if (!lastSummary) return 'Nothing to share yet';
    const card = renderShareCard({
      summary: lastSummary,
      presetName: lastPresetName,
      dateLabel: new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }),
      playerName: name.trim() || undefined,
      url: window.location.host || 'orbit-chaos-lab',
      backdrop: finishShot,
    });
    const text = `I scored ${lastSummary.total.toLocaleString('en-GB')} (${lastSummary.rank}) in Orbit & Chaos Lab. Can you beat it?`;
    const result = await shareOrDownloadCard(card, text);
    return result === 'shared' ? 'Shared' : result === 'downloaded' ? 'Score image saved' : 'Could not create image';
  },
  onChallengeLink: async (name) => {
    const url = buildChallengeUrl(name);
    if (!url) return 'Nothing to share yet';
    const nav = navigator as Navigator & { share?: (d: ShareData) => Promise<void> };
    if (nav.share && /Mobi|Android/i.test(navigator.userAgent)) {
      try {
        await nav.share({ title: 'Beat my Chaos Score', text: `Beat my ${lastSummary?.total.toLocaleString('en-GB')} in Orbit & Chaos Lab`, url });
        return 'Challenge shared';
      } catch {
        // fall through to copy
      }
    }
    return (await copyText(url)) ? 'Challenge link copied' : 'Could not copy the link';
  },
  onSubmitGlobal: async (name) => {
    if (!lastSummary || globalSubmitted) return 'Already submitted';
    if (lastSummary.mode === 'endless') return 'Endless runs are local only';
    setPlayerName(name);
    const res = await submitGlobalScore({
      name: name.trim() || 'Anonymous',
      score: lastSummary.total,
      mode: lastSummary.mode,
      presetId: currentPresetInfo().id,
      dailyKey: lastSummary.mode === 'daily' ? lastDailyKey : undefined,
      rank: lastSummary.rank,
      biggestImpact: lastSummary.biggestImpact,
    });
    if (res.ok) {
      globalSubmitted = true;
      return 'Submitted to the global leaderboard';
    }
    return `Could not submit: ${res.error}`;
  },
});

function getGlobalUiState(): GlobalUiState {
  return {
    muted: !settings.soundEnabled,
    isRecording: recorder.isRecording,
    timelapse,
    canUndo: undoStack.length > 0,
    canRedo: redoStack.length > 0,
    orbit: {
      config: { ...orbitConfig },
      paused: orbitPaused,
      rewinding,
      tool: orbitTool,
      boundaryMode: settings.boundaryMode,
    },
  };
}

const controls = new ControlsView(
  uiRoot,
  getGlobalUiState(),
  {
    onUndo: () => {
      if (!allowAssist('Undo')) return;
      const prev = undoStack.pop();
      if (!prev) return;
      redoStack.push(buildSnapshot());
      loadSnapshot(prev);
      sound.play('click');
    },
    onRedo: () => {
      if (!allowAssist('Redo')) return;
      const next = redoStack.pop();
      if (!next) return;
      undoStack.push(buildSnapshot());
      loadSnapshot(next);
      sound.play('click');
    },
    onScreenshot: () => {
      sound.play('click');
      captureScreenshot(canvasEl);
      progress.log('Saved PNG screenshot!');
    },
    onToggleRecord: () => {
      sound.play('click');
      if (recorder.isRecording) {
        recorder.stop();
        progress.log('Saved video recording!');
      } else {
        const started = recorder.start(canvasEl, () => syncUi());
        if (started) progress.log('Recording canvas video...');
        else progress.log('Video recording unsupported in this browser.', 'warn');
      }
      syncUi();
    },
    onToggleMute: () => {
      settings.soundEnabled = !settings.soundEnabled;
      saveSettings(settings);
      sound.setConfig(settings.soundEnabled, settings.volume, settings.ambientMusic);
      if (settings.soundEnabled) sound.unlock();
      syncUi();
    },
    onOpenSettings: () => settingsModal.show('settings', settings),
    onOpenHelp: () => settingsModal.show('help', settings),
    onOpenShare: () => shareModal.open(),
    onToggleTimelapse: () => {
      timelapse = !timelapse;
      if (timelapse) {
        orbitConfig.timeScale = Math.max(orbitConfig.timeScale, 2.2);
        orbitConfig.trailLength = Math.max(orbitConfig.trailLength, 180);
      }
      syncUi();
    },
  },
  {
    onConfigChange: (partial) => {
      if (dailyActive && ('gravity' in partial || 'chaosLevel' in partial || 'timeScale' in partial)) {
        const { gravity: _g, chaosLevel: _c, timeScale: _t, ...rest } = partial;
        void _g;
        void _c;
        void _t;
        partial = rest;
        progress.log('Gravity, chaos and speed are fixed in the daily challenge.', 'warn');
        syncUi();
      }
      orbitConfig = { ...orbitConfig, ...partial };
      if (partial.spawnType !== undefined || partial.is3D !== undefined || partial.showGrid !== undefined) {
        syncUi();
      }
    },
    onModeChange: (mode: SimMode) => {
      if (mode === orbitConfig.mode) return;
      pushUndoSnapshot();
      applyPreset(mode === 'pendulum' ? 'chaotic-pendulum' : 'binary-star');
      syncUi();
    },
    onToolChange: (tool) => {
      orbitTool = tool;
      syncUi();
    },
    onBoundaryChange: (mode) => {
      settings.boundaryMode = mode;
      saveSettings(settings);
      syncUi();
    },
    onTogglePlay: () => {
      orbitPaused = !orbitPaused;
      rewinding = false;
      syncUi();
    },
    onToggleRewind: () => {
      if (!rewinding && !allowAssist('Rewind')) return;
      rewinding = !rewinding;
      if (rewinding) orbitPaused = false;
      syncUi();
    },
    onReset: () => {
      pushUndoSnapshot();
      resetCurrent();
      syncUi();
    },
    onClearTrails: () => {
      for (const b of bodies) b.trail.length = 0;
      pendulum.trail1.length = 0;
      pendulum.trail2.length = 0;
    },
    onSelectPreset: (presetId) => {
      pushUndoSnapshot();
      applyPreset(presetId);
      syncUi();
    },
    onRandomize: () => {
      pushUndoSnapshot();
      orbitConfig.mode = 'nbody';
      dailyActive = false;
      activeChallenge = null;
      challengeSnapshot = null;
      bodies = createRandomUniverse();
      zones = [];
      orbitParticles = [];
      startRun();
      progress.log('Generated a randomized universe!');
      sound.play('launch');
      syncUi();
    },
    onSpawnSystem: (kind) => {
      pushUndoSnapshot();
      orbitConfig.mode = 'nbody';
      const offset = (Math.random() - 0.5) * 140;
      const added = kind === 'binary' ? spawnBinarySystem(offset, offset * 0.5) : spawnTrinarySystem(offset, offset * 0.5);
      for (const b of added) b.player = true;
      bodies.push(...added);
      armScoring();
      sound.play('launch');
      progress.log(`Spawned ${kind} star system!`);
      syncUi();
    },
    onDisaster: handleOrbitDisaster,
    onCameraAction: (action) => {
      if (action === 'zoom_in') canvasMgr.zoomBy(1.25);
      else if (action === 'zoom_out') canvasMgr.zoomBy(0.8);
      else canvasMgr.resetCamera();
    },
  }
);

function syncUi(): void {
  controls.sync(getGlobalUiState());
}

canvasEl.addEventListener('pointerdown', (e: PointerEvent) => {
  sound.unlock();
  if (activePointerId !== null) return;
  activePointerId = e.pointerId;
  canvasEl.setPointerCapture(e.pointerId);
  pointerMovedDist = 0;

  const world = canvasMgr.screenToWorld(e.clientX, e.clientY);

  if (orbitConfig.mode === 'pendulum') {
    const hit = hitTestPendulumBob(pendulum, world.x, world.y, 34);
    if (hit) {
      draggingBob = hit;
      dragPendulumBob(pendulum, hit, world.x, world.y);
      pendulum.trail1.length = 0;
      pendulum.trail2.length = 0;
    }
    return;
  }

  if (orbitTool === 'pan') {
    lastPanClient = { x: e.clientX, y: e.clientY };
    canvasMgr.camera.followBodyId = null;
  } else if (orbitTool === 'grab') {
    const hit = bodies.find((b) => Math.hypot(b.x - world.x, b.y - world.y) <= Math.max(b.radius + 12, 20));
    if (hit) {
      grabbedOrbitBodyId = hit.id;
      selectedBodyId = hit.id;
      hit.player = true;
      armScoring();
    } else {
      selectedBodyId = null;
    }
  } else if (orbitTool === 'pulse') {
    zones.push(createGravityZone(world.x, world.y, false, 240, 120000, 0.35));
    markNear(world.x, world.y, 360);
    armScoring();
    spawnParticles(orbitParticles, world.x, world.y, 20, '#38bdf8', 150, 400);
    sound.play('blackhole');
  } else if (orbitTool === 'repulsor') {
    zones.push(createGravityZone(world.x, world.y, true, 240, 130000, 0.35));
    markNear(world.x, world.y, 360);
    armScoring();
    spawnParticles(orbitParticles, world.x, world.y, 20, '#fb7185', 220, 400);
    sound.play('explode');
  } else if (orbitTool === 'well') {
    zones.push(createGravityZone(world.x, world.y, false, 165, 42000));
    markNear(world.x, world.y, 250);
    armScoring();
    sound.play('click');
  } else if (orbitTool === 'reverse_well') {
    zones.push(createGravityZone(world.x, world.y, true, 165, 45000));
    markNear(world.x, world.y, 250);
    armScoring();
    sound.play('click');
  } else {
    slingshotStart = world;
    slingshotCurrent = world;
  }
});

canvasEl.addEventListener('pointermove', (e: PointerEvent) => {
  if (activePointerId !== e.pointerId) return;
  const world = canvasMgr.screenToWorld(e.clientX, e.clientY);

  if (orbitConfig.mode === 'pendulum' && draggingBob) {
    dragPendulumBob(pendulum, draggingBob, world.x, world.y);
    return;
  }

  if (orbitTool === 'pan' && lastPanClient) {
    const eff = canvasMgr.getEffectiveScale();
    canvasMgr.camera.panX += (e.clientX - lastPanClient.x) / eff;
    canvasMgr.camera.panY += (e.clientY - lastPanClient.y) / eff;
    lastPanClient = { x: e.clientX, y: e.clientY };
  } else if (orbitTool === 'grab' && grabbedOrbitBodyId !== null) {
    const b = bodies.find((x) => x.id === grabbedOrbitBodyId);
    if (b) {
      b.player = true;
      b.vx = (world.x - b.x) * 8;
      b.vy = (world.y - b.y) * 8;
      b.x = world.x;
      b.y = world.y;
    }
  } else if (slingshotStart) {
    pointerMovedDist = Math.hypot(world.x - slingshotStart.x, world.y - slingshotStart.y);
    slingshotCurrent = world;
  }
});

function finishPointer(e: PointerEvent, cancelled: boolean): void {
  if (activePointerId !== e.pointerId) return;
  if (canvasEl.hasPointerCapture(e.pointerId)) {
    canvasEl.releasePointerCapture(e.pointerId);
  }

  if (!cancelled && orbitConfig.mode === 'nbody' && slingshotStart && slingshotCurrent) {
    const clickedBody = pointerMovedDist < 5
      ? bodies.find((b) => Math.hypot(b.x - slingshotStart!.x, b.y - slingshotStart!.y) <= Math.max(b.radius + 8, 16))
      : undefined;

    if (clickedBody) {
      selectedBodyId = clickedBody.id;
    } else {
      pushUndoSnapshot();
      const vx = (slingshotStart.x - slingshotCurrent.x) * SLINGSHOT_VELOCITY_SCALE;
      const vy = (slingshotStart.y - slingshotCurrent.y) * SLINGSHOT_VELOCITY_SCALE;
      bodies.push(
        createTypedBody({
          x: slingshotStart.x,
          y: slingshotStart.y,
          vx,
          vy,
          mass: orbitConfig.launchMass,
          bodyType: orbitConfig.spawnType,
          player: true,
        })
      );
      armScoring();
      sound.play('launch');
      progress.unlock('first-launch');
      syncUi();
    }
  }

  activePointerId = null;
  slingshotStart = null;
  slingshotCurrent = null;
  draggingBob = null;
  grabbedOrbitBodyId = null;
  lastPanClient = null;
}

canvasEl.addEventListener('pointerup', (e) => finishPointer(e, false));
canvasEl.addEventListener('pointercancel', (e) => finishPointer(e, true));

canvasEl.addEventListener(
  'wheel',
  (e: WheelEvent) => {
    e.preventDefault();
    canvasMgr.zoomBy(e.deltaY < 0 ? 1.12 : 0.89, e.clientX, e.clientY);
  },
  { passive: false }
);

const KONAMI = ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'b', 'a'];
let konamiPos = 0;

window.addEventListener('keydown', (e: KeyboardEvent) => {
  const tag = (e.target as HTMLElement | null)?.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
  if (scoreModal.isOpen()) return;

  if (e.key === KONAMI[konamiPos] || e.key.toLowerCase() === KONAMI[konamiPos]) {
    konamiPos++;
    if (konamiPos === KONAMI.length) {
      konamiPos = 0;
      triggerEasterEgg('Konami Code');
    }
  } else {
    konamiPos = 0;
  }

  if (e.code === 'Space') {
    e.preventDefault();
    orbitPaused = !orbitPaused;
    syncUi();
  } else if (e.key === 'Enter' && tag !== 'BUTTON') {
    primaryScoreAction();
  } else if (e.key === 'e' || e.key === 'E') {
    endRunNow();
  } else if (e.key === 'l' || e.key === 'L') {
    scoreModal.showLeaderboard(scorer.mode, dailyKey());
  } else if (e.key === 'r' || e.key === 'R') {
    resetCurrent();
    syncUi();
  } else if (e.key === 'c' || e.key === 'C') {
    handleOrbitDisaster('chaos');
  } else if (e.key === 't' || e.key === 'T') {
    timelapse = !timelapse;
    syncUi();
  } else if (e.key === 'h' || e.key === 'H' || e.key === '?') {
    settingsModal.show('help', settings);
  } else if ((e.metaKey || e.ctrlKey || e.key === 'z' || e.key === 'Z') && e.key.toLowerCase() === 'z') {
    const prev = allowAssist('Undo') ? undoStack.pop() : undefined;
    if (prev) {
      redoStack.push(buildSnapshot());
      loadSnapshot(prev);
    }
  } else if (e.key === 'y' || e.key === 'Y') {
    const next = allowAssist('Redo') ? redoStack.pop() : undefined;
    if (next) {
      undoStack.push(buildSnapshot());
      loadSnapshot(next);
    }
  }
});

async function hydrateInitialState(): Promise<void> {
  applyPreset('binary-star');
  syncUi();

  const params = new URLSearchParams(window.location.search);
  const sharedId = params.get('s');

  if (sharedId && isSupabaseConfigured) {
    const record = await loadSandboxFromSupabase(sharedId);
    if (record?.snapshot) {
      loadSnapshot(record.snapshot);
      startRun();
      return;
    }
  }

  if (window.location.hash.startsWith('#state=')) {
    const decoded = decodeSnapshotFromHash(window.location.hash);
    if (decoded) {
      loadSnapshot(decoded);
      if (decoded.challenge) beginChallenge(decoded.challenge, decoded);
      else startRun();
    }
  }

  if (!settings.showTutorialDone) {
    settingsModal.show('tutorial', settings);
  }
}

let lastTime = performance.now();
let fpsSmoothed = 60;
let hudTick = 0;

function tick(now: number): void {
  const rawDt = Math.min(0.033, Math.max(0.001, (now - lastTime) / 1000));
  lastTime = now;
  const timeSec = now / 1000;
  fpsSmoothed = fpsSmoothed * 0.9 + (1 / rawDt) * 0.1;

  const caps = getQualityCaps(settings.quality);

  if (shakeIntensity > 0.1) {
    shakeIntensity *= 0.88;
  } else {
    shakeIntensity = 0;
  }
  const shakeX = (Math.random() - 0.5) * shakeIntensity * 2;
  const shakeY = (Math.random() - 0.5) * shakeIntensity * 2;

  const { halfW, halfH } = currentHalfExtents();

  const pauseReason = orbitPaused
    ? 'paused'
    : rewinding
      ? 'rewinding'
      : timelapse
        ? 'time-lapse'
        : orbitConfig.timeScale > 2.01
          ? 'speed above 2x'
          : '';
  const scoringLive = orbitConfig.mode === 'nbody' && scorer.state === 'running' && pauseReason === '' && !draggingBob;

  if (rewinding && orbitConfig.mode === 'nbody') {
    const prev = rewindBuffer.pop();
    if (prev) {
      bodies = prev;
    } else {
      rewinding = false;
      orbitPaused = true;
      syncUi();
    }
  } else if (!orbitPaused && !draggingBob) {
    const simDt = rawDt * orbitConfig.timeScale;
    if (orbitConfig.mode === 'nbody') {
      if (hudTick % 2 === 0) {
        rewindBuffer.push(cloneBodiesLight(bodies));
        if (rewindBuffer.length > 180) rewindBuffer.shift();
      }

      const res = stepOrbitSimulation({
        bodies,
        zones,
        particles: orbitParticles,
        dt: simDt,
        gravity: orbitConfig.gravity,
        trailLength: orbitConfig.trailLength,
        chaosLevel: orbitConfig.chaosLevel,
        boundaryMode: currentBoundary(),
        halfW,
        halfH,
        maxBodies: caps.maxBodies,
        maxParticles: caps.maxParticles,
        hawkingEvaporation: settings.hawkingEvaporation,
      });
      bodies = res.bodies;
      shakeIntensity = Math.max(shakeIntensity, res.shake);
      recentOrbitEvents = Math.max(
        0,
        recentOrbitEvents * 0.96 + res.events.filter((ev) => ev.kind !== 'bounce').length
      );

      for (const ev of res.events) {
        if (scoringLive) scorer.addCollision(ev);
        if (ev.kind === 'bounce') continue;
        progress.log(ev.text, ev.kind === 'blackhole' ? 'warn' : 'info');
        if (ev.kind === 'merge') {
          sound.play('merge');
          progress.unlock('first-merge');
        } else if (ev.kind === 'shatter') {
          sound.play('shatter');
        } else if (ev.kind === 'blackhole') {
          sound.play('blackhole');
          progress.unlock('event-horizon');
          progress.bhConsumedCount++;
          if (progress.bhConsumedCount >= 3) progress.completeChallenge('feed-bh');
        }
      }
    } else {
      pendulum = stepPendulum(pendulum, simDt, orbitConfig.gravity, orbitConfig.trailLength);
    }
  }

  if (scoringLive) {
    scorer.tick(rawDt, {
      bodies,
      stability: lastStability,
      gravityG: BASE_G * orbitConfig.gravity,
    });
  }
  if (orbitConfig.mode === 'nbody') {
    const popups = scorer.drainPopups();
    if (popups.length > 0) scoreHud.showPopups(popups, (x, y) => canvasMgr.worldToScreen(x, y));
    const mult = scorer.multiplier;
    if (scorer.state === 'running' && mult > lastMultSeen) sound.play('combo');
    lastMultSeen = scorer.state === 'running' ? mult : 1;
    if (scorer.state === 'finished' && !finishHandled) handleFinish();
  }
  scoreHud.update({
    mode: scorer.mode,
    state: scorer.state,
    snapshot: scorer.snapshot(),
    paused: pauseReason !== '',
    pauseReason,
    assisted: scorer.assisted,
    best: currentBest,
    challengeText: activeChallenge
      ? `Beat ${activeChallenge.by ? activeChallenge.by + ': ' : ''}${activeChallenge.score.toLocaleString('en-GB')}`
      : null,
    visible: orbitConfig.mode === 'nbody',
  });

  if (canvasMgr.camera.followBodyId !== null) {
    const target = bodies.find((b) => b.id === canvasMgr.camera.followBodyId);
    if (target) {
      canvasMgr.camera.panX = -target.x;
      canvasMgr.camera.panY = -target.y;
    } else {
      canvasMgr.camera.followBodyId = null;
    }
  }

  let slingshot: SlingshotPreview | null = null;
  if (orbitConfig.mode === 'nbody' && slingshotStart && slingshotCurrent) {
    const vx = (slingshotStart.x - slingshotCurrent.x) * SLINGSHOT_VELOCITY_SCALE;
    const vy = (slingshotStart.y - slingshotCurrent.y) * SLINGSHOT_VELOCITY_SCALE;
    const launchR =
      orbitConfig.spawnType === 'black_hole'
        ? Math.max(12, radiusFromMass(orbitConfig.launchMass) * 0.72)
        : orbitConfig.spawnType === 'neutron_star'
          ? Math.max(5.5, radiusFromMass(orbitConfig.launchMass) * 0.48)
          : radiusFromMass(orbitConfig.launchMass);
    slingshot = {
      start: slingshotStart,
      current: slingshotCurrent,
      launchMass: orbitConfig.launchMass,
      launchRadius: launchR,
      predictedPath: predictTrajectory(
        bodies,
        { x: slingshotStart.x, y: slingshotStart.y, vx, vy, mass: orbitConfig.launchMass },
        65,
        0.022,
        orbitConfig.gravity
      ),
    };
  }

  renderFrame(canvasMgr.ctx, canvasMgr.viewport, {
    mode: orbitConfig.mode,
    bodies,
    pendulum,
    zones,
    particles: orbitParticles,
    showGrid: orbitConfig.showGrid,
    slingshot,
    draggingBob,
    theme: THEMES[settings.theme],
    camera: canvasMgr.camera,
    is3D: orbitConfig.is3D,
    glowEnabled: caps.glowEnabled,
    starCount: caps.starCount,
    selectedBodyId,
    boundaryMode: currentBoundary(),
    halfW,
    halfH,
    shakeX,
    shakeY,
    timeSec,
  });

  const avgSpeed =
    bodies.length > 0
      ? bodies.reduce((s, b) => s + Math.hypot(b.vx, b.vy), 0) / bodies.length
      : 0;
  sound.updateAmbientIntensity(avgSpeed / 260 + orbitConfig.chaosLevel * 0.5, orbitConfig.mode === 'pendulum' ? 'pendulum' : 'orbit');

  hudTick++;
  if (hudTick % 6 === 0) {
    const stab = analyzeOrbitStability(bodies, recentOrbitEvents);
    lastStability = stab.label;
    if (bodies.length >= 3 && stab.label === 'Stable' && !orbitPaused) {
      progress.stableTimer += 0.1;
      if (progress.stableTimer >= 10) progress.completeChallenge('stable-trio');
    } else {
      progress.stableTimer = 0;
    }

    let inspector: InspectorData | null = null;
    if (selectedBodyId !== null) {
      const b = bodies.find((x) => x.id === selectedBodyId);
      if (b) {
        const info = inspectBody(b, bodies, orbitConfig.gravity);
        inspector = {
          body: b,
          ...info,
          isFollowed: canvasMgr.camera.followBodyId === b.id,
        };
      }
    }

    const hint =
      orbitConfig.mode === 'pendulum'
        ? 'Drag either bob to set initial chaos angle'
        : `Tool: ${orbitTool} • Spawn: ${BODY_CATALOG[orbitConfig.spawnType].label}`;

    hud.update(
      {
        fps: fpsSmoothed,
        simMode: orbitConfig.mode,
        bodyCount: bodies.length,
        paused: orbitPaused,
        visible: orbitConfig.showHud && !timelapse,
        stabilityLabel: stab.label,
        stabilityColor: stab.color,
        hint,
      },
      progress.eventLog,
      progress.achievements,
      progress.challenges,
      inspector
    );
  }

  requestAnimationFrame(tick);
}

void hydrateInitialState().then(() => {
  requestAnimationFrame(tick);
});
