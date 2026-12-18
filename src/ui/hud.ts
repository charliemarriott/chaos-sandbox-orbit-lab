import type { Achievement, Challenge } from '../lib/achievements';
import type { Body, SimMode } from '../sim/types';

export interface HudStats {
  fps: number;
  simMode: SimMode;
  bodyCount: number;
  paused: boolean;
  visible: boolean;
  stabilityLabel: string;
  stabilityColor: string;
  hint: string;
}

export interface InspectorData {
  body: Body;
  speed: number;
  primaryName: string;
  orbitStatus: string;
  isFollowed: boolean;
}

export interface HudCallbacks {
  onInspectorAction: (
    bodyId: number,
    action: 'freeze' | 'mass_up' | 'mass_down' | 'size_up' | 'size_down' | 'follow' | 'delete'
  ) => void;
  onCloseInspector: () => void;
}

export class HudView {
  private root: HTMLElement;
  private container: HTMLDivElement;
  private statsEl: HTMLDivElement;
  private inspectorEl: HTMLDivElement;
  private logDrawerEl: HTMLDivElement;
  private toastEl: HTMLDivElement;
  private callbacks: HudCallbacks;
  private logOpen = false;
  private lastInspectorId: number | null = null;

  constructor(root: HTMLElement, callbacks: HudCallbacks) {
    this.root = root;
    this.callbacks = callbacks;
    this.container = document.createElement('div');
    this.container.className = 'pointer-events-none fixed left-3 top-14 md:top-3 z-20 flex flex-col gap-2 max-w-[270px]';

    this.statsEl = document.createElement('div');
    this.logDrawerEl = document.createElement('div');
    this.inspectorEl = document.createElement('div');
    this.toastEl = document.createElement('div');

    this.container.appendChild(this.statsEl);
    this.container.appendChild(this.logDrawerEl);
    this.container.appendChild(this.inspectorEl);
    this.root.appendChild(this.container);
    this.root.appendChild(this.toastEl);
  }

  public showToast(achievement: Achievement): void {
    this.toastEl.innerHTML = `
      <div class="fixed bottom-20 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2.5 rounded-2xl border border-amber-400/40 bg-slate-950/90 px-4 py-2.5 shadow-2xl backdrop-blur-xl animate-bounce">
        <span class="text-xl">${achievement.icon}</span>
        <div>
          <div class="text-[11px] font-bold uppercase tracking-wider text-amber-300">Achievement Unlocked</div>
          <div class="text-xs font-semibold text-white">${achievement.title}</div>
        </div>
      </div>
    `;
    setTimeout(() => {
      this.toastEl.innerHTML = '';
    }, 3400);
  }

  public update(
    stats: HudStats,
    eventLog: Array<{ time: string; text: string; kind: string }>,
    achievements: Achievement[],
    challenges: Challenge[],
    inspector: InspectorData | null
  ): void {
    this.container.style.opacity = stats.visible ? '1' : '0';

    const modeBadge =
      stats.simMode === 'pendulum' ? 'CHAOS PENDULUM' : 'ORBIT LAB';

    const countText =
      stats.simMode === 'pendulum'
        ? 'RK4 2-DOF'
        : `${stats.bodyCount} ${stats.bodyCount === 1 ? 'body' : 'bodies'}`;

    const unlockedCount = achievements.filter((a) => a.unlocked).length;

    this.statsEl.innerHTML = `
      <div class="pointer-events-auto rounded-xl border border-white/10 bg-slate-950/75 px-3 py-2 text-xs text-slate-200 backdrop-blur-md shadow-lg">
        <div class="flex items-center justify-between gap-2">
          <div class="flex items-center gap-2">
            <span class="font-bold tracking-wide text-cyan-300">${modeBadge}${stats.paused ? ' ⏸' : ''}</span>
            <span class="font-mono text-[11px] text-slate-300">${Math.round(stats.fps)} FPS</span>
          </div>
          <button
            type="button"
            data-hud-toggle="log"
            class="rounded-md border border-white/10 bg-white/5 px-1.5 py-0.5 text-[10px] text-slate-300 hover:bg-white/10"
          >
            Log/🏆 ${unlockedCount}/${achievements.length}
          </button>
        </div>
        <div class="mt-1 flex items-center gap-2 text-[11px] text-slate-300">
          <span class="font-mono">${countText}</span>
          ${
            stats.simMode === 'nbody'
              ? `<span class="text-slate-600">•</span><span style="color:${stats.stabilityColor}" class="font-semibold">${stats.stabilityLabel}</span>`
              : ''
          }
        </div>
        <p class="mt-0.5 text-[10px] text-slate-400 truncate">${stats.hint}</p>
      </div>
    `;

    this.statsEl.querySelector('[data-hud-toggle="log"]')?.addEventListener('click', () => {
      this.logOpen = !this.logOpen;
      this.renderLogDrawer(eventLog, achievements, challenges);
    });

    if (this.logOpen) {
      this.renderLogDrawer(eventLog, achievements, challenges);
    } else {
      this.logDrawerEl.innerHTML = '';
    }

    if (inspector) {
      this.renderInspector(inspector);
    } else if (this.lastInspectorId !== null) {
      this.inspectorEl.innerHTML = '';
      this.lastInspectorId = null;
    }
  }

  private renderLogDrawer(
    eventLog: Array<{ time: string; text: string; kind: string }>,
    achievements: Achievement[],
    challenges: Challenge[]
  ): void {
    const chHtml = challenges
      .map(
        (c) => `
      <div class="flex items-start gap-1.5 text-[10px] ${c.completed ? 'text-emerald-300' : 'text-slate-300'}">
        <span>${c.completed ? '✅' : '🎯'}</span>
        <span><b>${c.title}:</b> ${c.description}</span>
      </div>
    `
      )
      .join('');

    const achHtml = achievements
      .map(
        (a) => `
      <span title="${a.title}: ${a.description}" class="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] ${
        a.unlocked ? 'bg-amber-500/20 text-amber-200 border border-amber-400/30' : 'bg-white/5 text-slate-500'
      }">${a.icon} ${a.title}</span>
    `
      )
      .join('');

    const logHtml = eventLog
      .slice(0, 7)
      .map(
        (e) =>
          `<div class="text-[10px] leading-snug ${
            e.kind === 'epic' ? 'text-amber-300' : e.kind === 'warn' ? 'text-rose-300' : 'text-slate-400'
          }"><span class="font-mono text-slate-500">${e.time}</span> ${e.text}</div>`
      )
      .join('');

    this.logDrawerEl.innerHTML = `
      <div class="pointer-events-auto rounded-xl border border-white/10 bg-slate-950/88 p-2.5 backdrop-blur-xl shadow-xl space-y-2 max-h-[42dvh] overflow-y-auto lab-scroll">
        <div class="text-[10px] font-bold uppercase tracking-wider text-slate-400">Challenges</div>
        <div class="space-y-1">${chHtml}</div>
        <div class="text-[10px] font-bold uppercase tracking-wider text-slate-400 pt-1">Achievements</div>
        <div class="flex flex-wrap gap-1">${achHtml}</div>
        <div class="text-[10px] font-bold uppercase tracking-wider text-slate-400 pt-1">Event Log</div>
        <div class="space-y-1">${logHtml || '<div class="text-[10px] text-slate-500">No events yet.</div>'}</div>
      </div>
    `;
  }

  private renderInspector(data: InspectorData): void {
    const b = data.body;
    this.lastInspectorId = b.id;
    this.inspectorEl.innerHTML = `
      <div class="pointer-events-auto rounded-xl border border-cyan-400/30 bg-slate-950/85 p-2.5 text-xs backdrop-blur-xl shadow-xl space-y-2">
        <div class="flex items-center justify-between">
          <span class="font-semibold text-cyan-200 truncate">${b.name ?? `Body #${b.id}`}</span>
          <button type="button" data-insp="close" class="px-1.5 text-slate-400 hover:text-white">✕</button>
        </div>
        <div class="grid grid-cols-2 gap-1 text-[11px] text-slate-300">
          <div>Type: <span class="text-white capitalize">${(b.bodyType ?? 'planet').replace('_', ' ')}</span></div>
          <div>Mass: <span class="font-mono text-cyan-300">${b.mass.toFixed(1)}</span></div>
          <div>Speed: <span class="font-mono text-cyan-300">${data.speed.toFixed(1)}</span></div>
          <div>Temp: <span class="font-mono text-amber-300">${Math.round(b.temperature ?? 290)}K</span></div>
        </div>
        <div class="text-[10px] text-slate-400">
          Orbiting: <span class="text-slate-200">${data.primaryName}</span> (${data.orbitStatus})
        </div>
        <div class="grid grid-cols-3 gap-1 text-[10px]">
          <button type="button" data-insp="freeze" class="rounded bg-white/10 py-1 hover:bg-white/20">${b.frozen ? 'Unfreeze' : '❄️ Freeze'}</button>
          <button type="button" data-insp="mass_up" class="rounded bg-white/10 py-1 hover:bg-white/20">Mass 2×</button>
          <button type="button" data-insp="mass_down" class="rounded bg-white/10 py-1 hover:bg-white/20">Mass ½×</button>
          <button type="button" data-insp="size_up" class="rounded bg-white/10 py-1 hover:bg-white/20">Size +</button>
          <button type="button" data-insp="follow" class="rounded ${data.isFollowed ? 'bg-cyan-500/30 text-cyan-200' : 'bg-white/10'} py-1 hover:bg-white/20">🎯 Follow</button>
          <button type="button" data-insp="delete" class="rounded bg-rose-500/25 text-rose-200 py-1 hover:bg-rose-500/40">🗑 Delete</button>
        </div>
      </div>
    `;

    this.inspectorEl.querySelector('[data-insp="close"]')?.addEventListener('click', () => {
      this.callbacks.onCloseInspector();
    });
    this.inspectorEl.querySelectorAll<HTMLButtonElement>('[data-insp]').forEach((btn) => {
      const action = btn.dataset.insp;
      if (!action || action === 'close') return;
      btn.addEventListener('click', () => {
        this.callbacks.onInspectorAction(
          b.id,
          action as 'freeze' | 'mass_up' | 'mass_down' | 'size_up' | 'size_down' | 'follow' | 'delete'
        );
      });
    });
  }
}
