import type { BoundaryMode } from '../lib/settings';
import { BODY_CATALOG } from '../sim/orbitLab';
import { PRESETS } from '../sim/presets';
import type { BodyType, SimConfig, SimMode } from '../sim/types';

export type OrbitTool =
  | 'slingshot'
  | 'grab'
  | 'pulse'
  | 'repulsor'
  | 'well'
  | 'reverse_well'
  | 'pan';

export interface OrbitPanelState {
  config: SimConfig;
  paused: boolean;
  rewinding: boolean;
  tool: OrbitTool;
  boundaryMode: BoundaryMode;
}

export interface OrbitPanelCallbacks {
  onConfigChange: (partial: Partial<SimConfig>) => void;
  onModeChange: (mode: SimMode) => void;
  onToolChange: (tool: OrbitTool) => void;
  onBoundaryChange: (mode: BoundaryMode) => void;
  onTogglePlay: () => void;
  onToggleRewind: () => void;
  onReset: () => void;
  onClearTrails: () => void;
  onSelectPreset: (presetId: string) => void;
  onRandomize: () => void;
  onSpawnSystem: (kind: 'binary' | 'trinary') => void;
  onDisaster: (kind: 'supernova' | 'blackhole' | 'roguestar' | 'asteroid' | 'flare' | 'chaos') => void;
  onCameraAction: (action: 'zoom_in' | 'zoom_out' | 'reset') => void;
}

const TOOLS: Array<{ id: OrbitTool; label: string; icon: string }> = [
  { id: 'slingshot', label: 'Slingshot', icon: '🎯' },
  { id: 'grab', label: 'Grab/Inspect', icon: '✋' },
  { id: 'pulse', label: 'Pulse', icon: '🌀' },
  { id: 'repulsor', label: 'Repulse', icon: '💨' },
  { id: 'well', label: 'Grav Well', icon: '🔵' },
  { id: 'reverse_well', label: 'Anti-Grav', icon: '🔴' },
  { id: 'pan', label: 'Pan View', icon: '🗺️' },
];

export function renderOrbitPanelHtml(state: OrbitPanelState): string {
  const c = state.config;
  const presetOptions = PRESETS.map(
    (p) => `<option value="${p.id}" ${p.id === c.presetId ? 'selected' : ''}>${p.name}</option>`
  ).join('');

  const spawnButtons = (Object.keys(BODY_CATALOG) as BodyType[])
    .map((type) => {
      const spec = BODY_CATALOG[type];
      const active = c.spawnType === type;
      return `
        <button
          type="button"
          data-orbit-spawn="${type}"
          class="min-h-[38px] md:min-h-[32px] rounded-lg border px-1.5 py-1 text-[11px] font-medium transition flex items-center justify-center gap-1 ${
            active
              ? 'border-cyan-400/70 bg-cyan-500/25 text-cyan-100'
              : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
          }"
        >
          <span>${spec.icon}</span><span class="truncate">${spec.label}</span>
        </button>
      `;
    })
    .join('');

  const toolButtons = TOOLS.map((t) => {
    const active = state.tool === t.id;
    return `
      <button
        type="button"
        data-orbit-tool="${t.id}"
        class="min-h-[38px] md:min-h-[30px] rounded-lg border px-1.5 py-1 text-[11px] font-medium transition flex items-center justify-center gap-1 ${
          active
            ? 'border-indigo-400/70 bg-indigo-500/25 text-indigo-100'
            : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
        }"
      >
        <span>${t.icon}</span><span class="truncate">${t.label}</span>
      </button>
    `;
  }).join('');

  return `
    <div class="space-y-3 text-xs">
      <!-- Space / Double Pendulum Sub-Switch -->
      <div class="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-900/80 p-1 border border-white/10">
        <button type="button" data-orbit-mode="nbody" class="min-h-[40px] md:min-h-[30px] rounded-lg font-medium ${c.mode === 'nbody' ? 'bg-cyan-500/25 text-cyan-200 border border-cyan-400/40' : 'text-slate-400'}">N-Body Space</button>
        <button type="button" data-orbit-mode="pendulum" class="min-h-[40px] md:min-h-[30px] rounded-lg font-medium ${c.mode === 'pendulum' ? 'bg-fuchsia-500/25 text-fuchsia-200 border border-fuchsia-400/40' : 'text-slate-400'}">Double Pendulum</button>
      </div>

      <!-- Playback & Time -->
      <div class="grid grid-cols-4 gap-1">
        <button type="button" data-orbit-action="rewind" class="min-h-[42px] md:min-h-[32px] rounded-lg border ${state.rewinding ? 'border-amber-400 bg-amber-500/25 text-amber-200' : 'border-white/10 bg-white/5 text-slate-200'}">⏪ Rew</button>
        <button type="button" data-orbit-action="toggle-play" class="min-h-[42px] md:min-h-[32px] rounded-lg border border-white/15 bg-white/10 font-semibold">${state.paused ? '▶ Play' : '⏸ Pause'}</button>
        <button type="button" data-orbit-action="reset" class="min-h-[42px] md:min-h-[32px] rounded-lg border border-white/10 bg-white/5">↺ Reset</button>
        <button type="button" data-orbit-action="clear-trails" class="min-h-[42px] md:min-h-[32px] rounded-lg border border-white/10 bg-white/5">No Trails</button>
      </div>

      <!-- Preset & Randomize -->
      <div class="flex gap-1.5">
        <select data-orbit-preset class="min-h-[42px] md:min-h-[34px] flex-1 rounded-lg border border-white/10 bg-slate-900/90 px-2 text-slate-100 outline-none">
          ${presetOptions}
        </select>
        <button type="button" data-orbit-action="randomize" title="Randomize Universe" class="min-h-[42px] md:min-h-[34px] rounded-lg border border-cyan-400/30 bg-cyan-500/15 px-2.5 font-medium text-cyan-200 hover:bg-cyan-500/25">🎲</button>
      </div>

      ${
        c.mode === 'nbody'
          ? `
        <!-- Big Red Cause Chaos Button -->
        <button
          type="button"
          data-orbit-disaster="chaos"
          class="min-h-[44px] w-full rounded-xl bg-gradient-to-r from-rose-600 to-red-500 font-extrabold tracking-wider text-white shadow-lg shadow-rose-600/35 hover:brightness-110 active:scale-98 transition"
        >
          🔴 CAUSE CHAOS
        </button>

        <!-- Tool Mode -->
        <div>
          <div class="mb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">Pointer Tool</div>
          <div class="grid grid-cols-3 gap-1">${toolButtons}</div>
        </div>

        <!-- Spawner Type -->
        <div>
          <div class="mb-1 flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            <span>Spawn Object</span>
            <div class="flex gap-1">
              <button type="button" data-orbit-system="binary" class="rounded bg-white/10 px-1.5 py-0.5 text-[10px] text-cyan-200 hover:bg-white/20">+Binary</button>
              <button type="button" data-orbit-system="trinary" class="rounded bg-white/10 px-1.5 py-0.5 text-[10px] text-fuchsia-200 hover:bg-white/20">+Trinary</button>
            </div>
          </div>
          <div class="grid grid-cols-4 gap-1">${spawnButtons}</div>
        </div>

        <!-- Disasters -->
        <div>
          <div class="mb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">Disasters</div>
          <div class="grid grid-cols-3 gap-1 text-[11px]">
            <button type="button" data-orbit-disaster="supernova" class="min-h-[36px] md:min-h-[30px] rounded-lg border border-amber-400/30 bg-amber-500/15 text-amber-200">💥 Supernova</button>
            <button type="button" data-orbit-disaster="blackhole" class="min-h-[36px] md:min-h-[30px] rounded-lg border border-purple-400/30 bg-purple-500/15 text-purple-200">🕳️ Black Hole</button>
            <button type="button" data-orbit-disaster="roguestar" class="min-h-[36px] md:min-h-[30px] rounded-lg border border-rose-400/30 bg-rose-500/15 text-rose-200">🌟 Rogue Star</button>
            <button type="button" data-orbit-disaster="asteroid" class="min-h-[36px] md:min-h-[30px] rounded-lg border border-orange-400/30 bg-orange-500/15 text-orange-200 col-span-1">☄️ Killer Rock</button>
            <button type="button" data-orbit-disaster="flare" class="min-h-[36px] md:min-h-[30px] rounded-lg border border-yellow-400/30 bg-yellow-500/15 text-yellow-200 col-span-2">☀️ Solar Flare</button>
          </div>
        </div>
      `
          : ''
      }

      <!-- Sliders -->
      <div class="space-y-2">
        <div>
          <div class="mb-0.5 flex justify-between"><span>Speed</span><span class="font-mono text-cyan-300">${c.timeScale.toFixed(2)}×</span></div>
          <input type="range" data-orbit-slider="timeScale" min="0.1" max="5.0" step="0.05" value="${c.timeScale}" class="lab-slider w-full" />
        </div>
        <div>
          <div class="mb-0.5 flex justify-between"><span>Gravity</span><span class="font-mono text-cyan-300">${c.gravity.toFixed(2)}×</span></div>
          <input type="range" data-orbit-slider="gravity" min="0.1" max="3.0" step="0.05" value="${c.gravity}" class="lab-slider w-full" />
        </div>
        ${
          c.mode === 'nbody'
            ? `
          <div>
            <div class="mb-0.5 flex justify-between"><span>Chaos Level</span><span class="font-mono text-rose-300">${Math.round(c.chaosLevel * 100)}%</span></div>
            <input type="range" data-orbit-slider="chaosLevel" min="0" max="1" step="0.05" value="${c.chaosLevel}" class="lab-slider w-full" />
          </div>
        `
            : ''
        }
        <div>
          <div class="mb-0.5 flex justify-between"><span>Trail Length</span><span class="font-mono text-cyan-300">${c.trailLength}</span></div>
          <input type="range" data-orbit-slider="trailLength" min="0" max="240" step="10" value="${c.trailLength}" class="lab-slider w-full" />
        </div>
      </div>

      <!-- Screen Boundaries & Camera -->
      <div class="space-y-1.5 pt-1">
        <div class="flex items-center justify-between gap-1 text-[11px]">
          <span class="text-slate-400">Screen Walls:</span>
          <div class="flex gap-1">
            ${(['bounce', 'wrap', 'open'] as BoundaryMode[])
              .map(
                (bm) => `
              <button type="button" data-orbit-boundary="${bm}" class="rounded px-2 py-1 capitalize border ${
                state.boundaryMode === bm ? 'border-cyan-400/60 bg-cyan-500/20 text-cyan-200' : 'border-white/10 bg-white/5 text-slate-400'
              }">${bm}</button>
            `
              )
              .join('')}
          </div>
        </div>
        <div class="grid grid-cols-5 gap-1 text-[11px]">
          <button type="button" data-orbit-cam="zoom_in" class="min-h-[34px] rounded border border-white/10 bg-white/5">🔍+</button>
          <button type="button" data-orbit-cam="zoom_out" class="min-h-[34px] rounded border border-white/10 bg-white/5">🔍-</button>
          <button type="button" data-orbit-cam="reset" class="min-h-[34px] rounded border border-white/10 bg-white/5">⌖ Fit</button>
          <button type="button" data-orbit-action="toggle-3d" class="min-h-[34px] rounded border ${c.is3D ? 'border-cyan-400 bg-cyan-500/25 text-cyan-200' : 'border-white/10 bg-white/5'}">${c.is3D ? '3D' : '2D'}</button>
          <button type="button" data-orbit-action="toggle-grid" class="min-h-[34px] rounded border ${c.showGrid ? 'border-cyan-400 bg-cyan-500/25 text-cyan-200' : 'border-white/10 bg-white/5'}">Grid</button>
        </div>
      </div>
    </div>
  `;
}

export function bindOrbitPanelEvents(root: HTMLElement, cb: OrbitPanelCallbacks, state: OrbitPanelState): void {
  root.querySelectorAll<HTMLButtonElement>('[data-orbit-mode]').forEach((btn) => {
    btn.addEventListener('click', () => cb.onModeChange(btn.dataset.orbitMode as SimMode));
  });

  root.querySelectorAll<HTMLButtonElement>('[data-orbit-tool]').forEach((btn) => {
    btn.addEventListener('click', () => cb.onToolChange(btn.dataset.orbitTool as OrbitTool));
  });

  root.querySelectorAll<HTMLButtonElement>('[data-orbit-spawn]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const type = btn.dataset.orbitSpawn as BodyType;
      cb.onConfigChange({ spawnType: type, launchMass: BODY_CATALOG[type].defaultMass });
      cb.onToolChange('slingshot');
    });
  });

  root.querySelectorAll<HTMLButtonElement>('[data-orbit-system]').forEach((btn) => {
    btn.addEventListener('click', () => cb.onSpawnSystem(btn.dataset.orbitSystem as 'binary' | 'trinary'));
  });

  root.querySelectorAll<HTMLButtonElement>('[data-orbit-disaster]').forEach((btn) => {
    btn.addEventListener('click', () =>
      cb.onDisaster(btn.dataset.orbitDisaster as 'supernova' | 'blackhole' | 'roguestar' | 'asteroid' | 'flare' | 'chaos')
    );
  });

  root.querySelectorAll<HTMLButtonElement>('[data-orbit-boundary]').forEach((btn) => {
    btn.addEventListener('click', () => cb.onBoundaryChange(btn.dataset.orbitBoundary as BoundaryMode));
  });

  root.querySelectorAll<HTMLButtonElement>('[data-orbit-cam]').forEach((btn) => {
    btn.addEventListener('click', () => cb.onCameraAction(btn.dataset.orbitCam as 'zoom_in' | 'zoom_out' | 'reset'));
  });

  root.querySelectorAll<HTMLButtonElement>('[data-orbit-action]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const act = btn.dataset.orbitAction;
      if (act === 'toggle-play') cb.onTogglePlay();
      else if (act === 'rewind') cb.onToggleRewind();
      else if (act === 'reset') cb.onReset();
      else if (act === 'clear-trails') cb.onClearTrails();
      else if (act === 'randomize') cb.onRandomize();
      else if (act === 'toggle-3d') cb.onConfigChange({ is3D: !state.config.is3D });
      else if (act === 'toggle-grid') cb.onConfigChange({ showGrid: !state.config.showGrid });
    });
  });

  root.querySelector<HTMLSelectElement>('[data-orbit-preset]')?.addEventListener('change', (e) => {
    cb.onSelectPreset((e.target as HTMLSelectElement).value);
  });

  root.querySelectorAll<HTMLInputElement>('[data-orbit-slider]').forEach((input) => {
    input.addEventListener('input', () => {
      const key = input.dataset.orbitSlider as 'gravity' | 'timeScale' | 'trailLength' | 'chaosLevel';
      const val = Number(input.value);
      cb.onConfigChange({ [key]: val });
      const label = input.previousElementSibling?.querySelector('.font-mono');
      if (label) {
        if (key === 'trailLength') label.textContent = `${val}`;
        else if (key === 'chaosLevel') label.textContent = `${Math.round(val * 100)}%`;
        else label.textContent = `${val.toFixed(2)}×`;
      }
    });
  });
}
