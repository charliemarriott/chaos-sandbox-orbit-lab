import type { AppSettings, BoundaryMode, QualityLevel } from '../lib/settings';
import { THEMES, type ThemeId } from '../lib/themes';

export type ModalKind = 'settings' | 'help' | 'tutorial' | null;

export class SettingsHelpModal {
  private root: HTMLElement;
  private openKind: ModalKind = null;
  private settings: AppSettings;
  private onUpdateSettings: (partial: Partial<AppSettings>) => void;

  constructor(
    root: HTMLElement,
    settings: AppSettings,
    onUpdateSettings: (partial: Partial<AppSettings>) => void
  ) {
    this.root = root;
    this.settings = settings;
    this.onUpdateSettings = onUpdateSettings;
  }

  public show(kind: ModalKind, latestSettings?: AppSettings): void {
    if (latestSettings) this.settings = latestSettings;
    this.openKind = kind;
    this.render();
  }

  public close(): void {
    this.openKind = null;
    this.root.innerHTML = '';
  }

  private render(): void {
    if (!this.openKind) {
      this.root.innerHTML = '';
      return;
    }

    if (this.openKind === 'tutorial') {
      this.root.innerHTML = `
        <div class="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div class="w-full max-w-md rounded-2xl border border-cyan-400/30 bg-slate-950/95 p-5 shadow-2xl space-y-4">
            <div class="flex items-center justify-between">
              <h2 class="text-base font-bold text-cyan-300">Welcome to Chaos Sandbox Orbit Lab 🌌</h2>
              <button type="button" data-close class="px-2 py-1 text-slate-400 hover:text-white">✕</button>
            </div>
            <div class="space-y-2.5 text-xs text-slate-200 leading-relaxed">
              <p><b class="text-cyan-300">1. Drag to Slingshot:</b> Pull back anywhere on the canvas to launch planets, stars, comets, or black holes with live orbit path prediction.</p>
              <p><b class="text-amber-300">2. Cause Chaos:</b> Trigger supernovas, rogue stars, planet-killer asteroids, or hit the big red <b>CAUSE CHAOS</b> button.</p>
              <p><b class="text-fuchsia-300">3. Inspect &amp; Follow:</b> Click any body to inspect its mass, speed, and orbit—or freeze, resize, and follow it with the camera.</p>
            </div>
            <button type="button" data-dismiss-tutorial class="min-h-[44px] w-full rounded-xl bg-gradient-to-r from-cyan-500 to-indigo-500 font-semibold text-white">
              Let's Play!
            </button>
          </div>
        </div>
      `;
      this.root.querySelector('[data-close]')?.addEventListener('click', () => this.close());
      this.root.querySelector('[data-dismiss-tutorial]')?.addEventListener('click', () => {
        this.onUpdateSettings({ showTutorialDone: true });
        this.close();
      });
      return;
    }

    if (this.openKind === 'help') {
      this.root.innerHTML = `
        <div class="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div class="w-full max-w-md rounded-2xl border border-white/15 bg-slate-950/95 p-5 shadow-2xl space-y-3">
            <div class="flex items-center justify-between">
              <h2 class="text-sm font-bold text-white">Shortcuts &amp; Controls</h2>
              <button type="button" data-close class="px-2 py-1 text-slate-400 hover:text-white">✕</button>
            </div>
            <div class="grid grid-cols-2 gap-2 text-xs text-slate-300">
              <div class="rounded-lg bg-white/5 p-2"><kbd class="font-mono text-cyan-300">Space</kbd> Play / Pause</div>
              <div class="rounded-lg bg-white/5 p-2"><kbd class="font-mono text-cyan-300">R</kbd> Reset Current</div>
              <div class="rounded-lg bg-white/5 p-2"><kbd class="font-mono text-cyan-300">C</kbd> Cause Chaos</div>
              <div class="rounded-lg bg-white/5 p-2"><kbd class="font-mono text-cyan-300">T</kbd> Time-Lapse Mode</div>
              <div class="rounded-lg bg-white/5 p-2"><kbd class="font-mono text-cyan-300">Z / Y</kbd> Undo / Redo</div>
              <div class="rounded-lg bg-white/5 p-2"><kbd class="font-mono text-cyan-300">Scroll</kbd> Zoom Orbit Lab</div>
              <div class="rounded-lg bg-white/5 p-2"><kbd class="font-mono text-cyan-300">Enter</kbd> Start / Restart score run</div>
              <div class="rounded-lg bg-white/5 p-2"><kbd class="font-mono text-cyan-300">E</kbd> End run, show score</div>
              <div class="rounded-lg bg-white/5 p-2"><kbd class="font-mono text-cyan-300">L</kbd> Leaderboard</div>
            </div>
            <p class="text-[11px] text-slate-400">Psst... try typing the Konami code (↑↑↓↓←→←→BA) or saving a build named <b>"42"</b> for an Easter egg!</p>
            <button type="button" data-open-tut class="min-h-[40px] w-full rounded-xl border border-white/15 bg-white/10 text-xs font-medium text-white">Replay Quick Tutorial</button>
          </div>
        </div>
      `;
      this.root.querySelector('[data-close]')?.addEventListener('click', () => this.close());
      this.root.querySelector('[data-open-tut]')?.addEventListener('click', () => this.show('tutorial'));
      return;
    }

    const themeButtons = (Object.keys(THEMES) as ThemeId[])
      .map(
        (id) => `
      <button
        type="button"
        data-set-theme="${id}"
        class="min-h-[38px] rounded-lg border px-2 text-xs font-medium ${
          this.settings.theme === id ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200' : 'border-white/10 bg-white/5 text-slate-300'
        }"
      >${THEMES[id].name}</button>
    `
      )
      .join('');

    this.root.innerHTML = `
      <div class="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
        <div class="w-full max-w-md rounded-2xl border border-white/15 bg-slate-950/95 p-5 shadow-2xl space-y-4 text-xs">
          <div class="flex items-center justify-between">
            <h2 class="text-sm font-bold text-white">Lab Settings</h2>
            <button type="button" data-close class="px-2 py-1 text-slate-400 hover:text-white">✕</button>
          </div>

          <div>
            <div class="mb-1.5 font-semibold text-slate-300">Theme</div>
            <div class="grid grid-cols-2 gap-1.5">${themeButtons}</div>
          </div>

          <div>
            <div class="mb-1.5 font-semibold text-slate-300">Performance &amp; Quality</div>
            <div class="grid grid-cols-3 gap-1.5">
              ${(['low', 'medium', 'high'] as QualityLevel[])
                .map(
                  (q) => `
                <button type="button" data-set-quality="${q}" class="min-h-[36px] rounded-lg border capitalize ${
                  this.settings.quality === q ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200' : 'border-white/10 bg-white/5 text-slate-300'
                }">${q}</button>
              `
                )
                .join('')}
            </div>
          </div>

          <div class="space-y-2">
            <div class="flex items-center justify-between">
              <span class="font-semibold text-slate-300">Sound Effects</span>
              <button type="button" data-toggle-sound class="rounded-lg border px-3 py-1 ${this.settings.soundEnabled ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200' : 'border-white/10 bg-white/5 text-slate-400'}">${this.settings.soundEnabled ? 'On' : 'Muted'}</button>
            </div>
            <div class="flex items-center justify-between">
              <span class="font-semibold text-slate-300">Reactive Ambient Music</span>
              <button type="button" data-toggle-ambient class="rounded-lg border px-3 py-1 ${this.settings.ambientMusic ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200' : 'border-white/10 bg-white/5 text-slate-400'}">${this.settings.ambientMusic ? 'On' : 'Off'}</button>
            </div>
            <div>
              <div class="mb-1 flex justify-between text-slate-300"><span>Volume</span><span class="font-mono">${Math.round(this.settings.volume * 100)}%</span></div>
              <input type="range" data-set-vol min="0" max="1" step="0.05" value="${this.settings.volume}" class="lab-slider w-full" />
            </div>
          </div>

          <div class="space-y-2 border-t border-white/10 pt-3">
            <div class="flex items-center justify-between">
              <span class="text-slate-300">Screen Borders (Orbit Lab)</span>
              <div class="flex gap-1">
                ${(['bounce', 'wrap', 'open'] as BoundaryMode[])
                  .map(
                    (b) => `<button type="button" data-set-bound="${b}" class="rounded border px-2 py-1 capitalize ${this.settings.boundaryMode === b ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200' : 'border-white/10 bg-white/5'}">${b}</button>`
                  )
                  .join('')}
              </div>
            </div>
            <div class="flex items-center justify-between">
              <span class="text-slate-300">Black Hole Hawking Evaporation</span>
              <button type="button" data-toggle-hawking class="rounded-lg border px-3 py-1 ${this.settings.hawkingEvaporation ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200' : 'border-white/10 bg-white/5 text-slate-400'}">${this.settings.hawkingEvaporation ? 'On' : 'Off'}</button>
            </div>
          </div>
        </div>
      </div>
    `;

    this.root.querySelector('[data-close]')?.addEventListener('click', () => this.close());
    this.root.querySelectorAll<HTMLButtonElement>('[data-set-theme]').forEach((b) =>
      b.addEventListener('click', () => {
        this.settings.theme = b.dataset.setTheme as ThemeId;
        this.onUpdateSettings({ theme: this.settings.theme });
        this.render();
      })
    );
    this.root.querySelectorAll<HTMLButtonElement>('[data-set-quality]').forEach((b) =>
      b.addEventListener('click', () => {
        this.settings.quality = b.dataset.setQuality as QualityLevel;
        this.onUpdateSettings({ quality: this.settings.quality });
        this.render();
      })
    );
    this.root.querySelectorAll<HTMLButtonElement>('[data-set-bound]').forEach((b) =>
      b.addEventListener('click', () => {
        this.settings.boundaryMode = b.dataset.setBound as BoundaryMode;
        this.onUpdateSettings({ boundaryMode: this.settings.boundaryMode });
        this.render();
      })
    );
    this.root.querySelector('[data-toggle-sound]')?.addEventListener('click', () => {
      this.settings.soundEnabled = !this.settings.soundEnabled;
      this.onUpdateSettings({ soundEnabled: this.settings.soundEnabled });
      this.render();
    });
    this.root.querySelector('[data-toggle-ambient]')?.addEventListener('click', () => {
      this.settings.ambientMusic = !this.settings.ambientMusic;
      this.onUpdateSettings({ ambientMusic: this.settings.ambientMusic });
      this.render();
    });
    this.root.querySelector('[data-toggle-hawking]')?.addEventListener('click', () => {
      this.settings.hawkingEvaporation = !this.settings.hawkingEvaporation;
      this.onUpdateSettings({ hawkingEvaporation: this.settings.hawkingEvaporation });
      this.render();
    });
    const vol = this.root.querySelector<HTMLInputElement>('[data-set-vol]');
    vol?.addEventListener('input', () => {
      this.settings.volume = Number(vol.value);
      this.onUpdateSettings({ volume: this.settings.volume });
    });
  }
}
