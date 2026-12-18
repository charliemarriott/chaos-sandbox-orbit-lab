import {
  bindOrbitPanelEvents,
  renderOrbitPanelHtml,
  type OrbitPanelCallbacks,
  type OrbitPanelState,
} from './orbitPanel';

export interface GlobalTopCallbacks {
  onUndo: () => void;
  onRedo: () => void;
  onScreenshot: () => void;
  onToggleRecord: () => void;
  onToggleMute: () => void;
  onOpenSettings: () => void;
  onOpenHelp: () => void;
  onOpenShare: () => void;
  onToggleTimelapse: () => void;
}

export interface GlobalUiState {
  muted: boolean;
  isRecording: boolean;
  timelapse: boolean;
  canUndo: boolean;
  canRedo: boolean;
  orbit: OrbitPanelState;
}

export class ControlsView {
  private root: HTMLElement;
  private globalCb: GlobalTopCallbacks;
  private orbitCb: OrbitPanelCallbacks;
  private state: GlobalUiState;
  private desktopCollapsed = false;
  private mobileDrawerOpen = false;

  constructor(
    root: HTMLElement,
    initialState: GlobalUiState,
    globalCb: GlobalTopCallbacks,
    orbitCb: OrbitPanelCallbacks
  ) {
    this.root = root;
    this.state = initialState;
    this.globalCb = globalCb;
    this.orbitCb = orbitCb;
    this.render();
  }

  public sync(nextState: GlobalUiState): void {
    this.state = nextState;
    this.render();
  }

  private render(): void {
    if (this.state.timelapse) {
      this.root.innerHTML = `
        <button
          type="button"
          data-global="timelapse"
          class="fixed right-3 top-3 z-40 rounded-xl border border-white/15 bg-slate-950/75 px-3 py-2 text-xs font-semibold text-cyan-200 backdrop-blur-md hover:bg-slate-900"
        >
          ⏱ Exit Time-Lapse (T)
        </button>
      `;
      this.root.querySelector('[data-global="timelapse"]')?.addEventListener('click', () => {
        this.globalCb.onToggleTimelapse();
      });
      return;
    }

    const s = this.state;

    this.root.innerHTML = `
      <!-- Top Utility Bar -->
      <header class="pointer-events-none fixed inset-x-0 top-0 z-30 flex items-center justify-center gap-2 px-3 safe-top pt-2">
        <div class="pointer-events-auto hidden md:flex items-center gap-1 rounded-2xl border border-white/10 bg-slate-950/75 px-2 py-1 backdrop-blur-xl shadow-xl text-xs">
          <span class="px-2 font-bold tracking-wide text-cyan-300">🪐 Orbit Lab</span>
          <span class="text-slate-700">|</span>
          <button type="button" data-global="undo" ${s.canUndo ? '' : 'disabled'} title="Undo (Z)" class="min-h-[32px] min-w-[32px] rounded-lg hover:bg-white/10 disabled:opacity-35">↶</button>
          <button type="button" data-global="redo" ${s.canRedo ? '' : 'disabled'} title="Redo (Y)" class="min-h-[32px] min-w-[32px] rounded-lg hover:bg-white/10 disabled:opacity-35">↷</button>
          <button type="button" data-global="screenshot" title="Screenshot PNG" class="min-h-[32px] min-w-[32px] rounded-lg hover:bg-white/10">📸</button>
          <button type="button" data-global="record" title="Record Video" class="min-h-[32px] min-w-[32px] rounded-lg ${s.isRecording ? 'bg-rose-500/35 text-rose-200 animate-pulse' : 'hover:bg-white/10'}">🎥</button>
          <button type="button" data-global="timelapse" title="Time-Lapse (T)" class="min-h-[32px] min-w-[32px] rounded-lg hover:bg-white/10">⏱️</button>
          <button type="button" data-global="mute" title="Mute / Unmute" class="min-h-[32px] min-w-[32px] rounded-lg hover:bg-white/10">${s.muted ? '🔇' : '🔊'}</button>
          <button type="button" data-global="share" title="Save & Share" class="min-h-[32px] px-2 rounded-lg bg-cyan-500/20 text-cyan-200 hover:bg-cyan-500/30 font-medium">Share</button>
          <button type="button" data-global="settings" title="Settings" class="min-h-[32px] min-w-[32px] rounded-lg hover:bg-white/10">⚙️</button>
          <button type="button" data-global="help" title="Help & Shortcuts" class="min-h-[32px] min-w-[32px] rounded-lg hover:bg-white/10">❓</button>
        </div>
      </header>

      <!-- Desktop Collapsible Right Panel -->
      <aside class="hidden md:block fixed right-3 top-3 z-30 w-[308px]">
        <div class="rounded-2xl border border-white/10 bg-slate-950/80 backdrop-blur-xl shadow-2xl overflow-hidden">
          <div class="flex items-center justify-between px-3.5 py-2 border-b border-white/10">
            <span class="text-xs font-bold tracking-wide text-slate-100">🪐 Orbit Lab Controls</span>
            <button
              type="button"
              data-global="toggle-desktop"
              class="rounded-lg px-2 py-1 text-[11px] text-slate-300 hover:bg-white/10"
            >
              ${this.desktopCollapsed ? 'Expand' : 'Hide'}
            </button>
          </div>
          ${
            this.desktopCollapsed
              ? ''
              : `<div class="p-3 max-h-[calc(100dvh-70px)] overflow-y-auto lab-scroll">${renderOrbitPanelHtml(s.orbit)}</div>`
          }
        </div>
      </aside>

      <!-- Mobile Bottom Bar & Drawer (< 768px) -->
      <div class="md:hidden fixed inset-x-0 bottom-0 z-30 pointer-events-none">
        ${
          this.mobileDrawerOpen
            ? `
          <div class="pointer-events-auto mx-2 mb-2 rounded-2xl border border-white/15 bg-slate-950/92 p-3 backdrop-blur-xl shadow-2xl max-h-[68dvh] overflow-y-auto lab-scroll">
            <div class="mb-2.5 flex items-center justify-between">
              <div class="flex gap-1.5">
                <button type="button" data-global="undo" ${s.canUndo ? '' : 'disabled'} class="min-h-[38px] min-w-[38px] rounded-lg bg-white/10 disabled:opacity-35">↶</button>
                <button type="button" data-global="screenshot" class="min-h-[38px] min-w-[38px] rounded-lg bg-white/10">📸</button>
                <button type="button" data-global="mute" class="min-h-[38px] min-w-[38px] rounded-lg bg-white/10">${s.muted ? '🔇' : '🔊'}</button>
                <button type="button" data-global="settings" class="min-h-[38px] min-w-[38px] rounded-lg bg-white/10">⚙️</button>
                <button type="button" data-global="help" class="min-h-[38px] min-w-[38px] rounded-lg bg-white/10">❓</button>
              </div>
              <button
                type="button"
                data-global="toggle-mobile"
                class="min-h-[40px] rounded-lg bg-white/10 px-3 text-xs font-semibold text-slate-200"
              >
                Done
              </button>
            </div>
            ${renderOrbitPanelHtml(s.orbit)}
          </div>
        `
            : ''
        }

        <div class="pointer-events-auto safe-bottom mx-2 mb-1 flex items-center gap-1.5 rounded-2xl border border-white/15 bg-slate-950/85 p-1.5 backdrop-blur-xl shadow-2xl">
          <button
            type="button"
            data-mobile-play
            class="min-h-[44px] flex-1 rounded-xl bg-white/10 text-xs font-semibold text-slate-100"
          >
            ${s.orbit.paused ? '▶ Play' : '⏸ Pause'}
          </button>
          <button
            type="button"
            data-global="share"
            class="min-h-[44px] min-w-[44px] rounded-xl bg-cyan-500/20 border border-cyan-400/30 px-3 text-xs font-medium text-cyan-200"
          >
            Share
          </button>
          <button
            type="button"
            data-global="toggle-mobile"
            class="min-h-[44px] flex-1 rounded-xl bg-indigo-500/25 border border-indigo-400/35 text-xs font-semibold text-indigo-100"
          >
            ${this.mobileDrawerOpen ? 'Close' : 'Controls'}
          </button>
        </div>
      </div>
    `;

    this.bindGlobalEvents();
    bindOrbitPanelEvents(this.root, this.orbitCb, s.orbit);
  }

  private bindGlobalEvents(): void {
    this.root.querySelectorAll<HTMLButtonElement>('[data-global]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const act = btn.dataset.global;
        if (act === 'toggle-desktop') {
          this.desktopCollapsed = !this.desktopCollapsed;
          this.render();
        } else if (act === 'toggle-mobile') {
          this.mobileDrawerOpen = !this.mobileDrawerOpen;
          this.render();
        } else if (act === 'undo') this.globalCb.onUndo();
        else if (act === 'redo') this.globalCb.onRedo();
        else if (act === 'screenshot') this.globalCb.onScreenshot();
        else if (act === 'record') this.globalCb.onToggleRecord();
        else if (act === 'timelapse') this.globalCb.onToggleTimelapse();
        else if (act === 'mute') this.globalCb.onToggleMute();
        else if (act === 'settings') this.globalCb.onOpenSettings();
        else if (act === 'help') this.globalCb.onOpenHelp();
        else if (act === 'share') this.globalCb.onOpenShare();
      });
    });

    this.root.querySelector('[data-mobile-play]')?.addEventListener('click', () => {
      this.orbitCb.onTogglePlay();
    });
  }
}
