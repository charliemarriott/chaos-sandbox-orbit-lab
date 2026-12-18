import { formatScore, type Popup, type RunState, type ScoreMode, type ScoreSnapshot } from '../lib/scoring';

export interface ScoreHudCallbacks {
  onModeChange: (mode: ScoreMode) => void;
  onPrimary: () => void;
  onLeaderboard: () => void;
  onHelp: () => void;
}

export interface ScoreHudState {
  mode: ScoreMode;
  state: RunState;
  snapshot: ScoreSnapshot;
  paused: boolean; // scoring paused for this frame (timelapse, pause, rewind, fast speed)
  pauseReason: string;
  assisted: boolean;
  best: number | null;
  challengeText: string | null;
  visible: boolean;
}

const CATEGORY_COLORS: Record<string, string> = {
  destruction: '#fbbf24',
  energy: '#38bdf8',
  chaos: '#f472b6',
  survival: '#4ade80',
};

const TIER_SIZE = [13, 16, 21, 28];

function fmtTime(sec: number): string {
  const s = Math.max(0, Math.ceil(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export class ScoreHud {
  private root: HTMLDivElement;
  private scoreEl!: HTMLElement;
  private timerEl!: HTMLElement;
  private labelEl!: HTMLElement;
  private multEl!: HTMLElement;
  private comboEl!: HTMLElement;
  private subEl!: HTMLElement;
  private primaryBtn!: HTMLButtonElement;
  private panel!: HTMLElement;
  private modeBtns: Record<string, HTMLButtonElement> = {};
  private displayed = 0;
  private lastMult = 1;
  private cache: Record<string, string> = {};
  private lastFrame = performance.now();
  private canvasHost: HTMLElement;

  constructor(host: HTMLElement, private cb: ScoreHudCallbacks) {
    this.canvasHost = host;
    this.root = document.createElement('div');
    this.root.id = 'score-hud';
    this.root.className =
      'pointer-events-none fixed bottom-[5.25rem] left-1/2 z-20 flex -translate-x-1/2 flex-col items-center gap-1.5 md:bottom-auto md:left-3 md:top-[5.5rem] md:translate-x-0 lg:left-1/2 lg:top-14 lg:-translate-x-1/2';
    this.root.innerHTML = `
      <div data-s="panel" class="pointer-events-auto w-[284px] rounded-2xl border border-white/10 bg-slate-950/75 px-3.5 py-2 text-center shadow-xl backdrop-blur-xl md:w-[300px]">
        <div class="flex items-center justify-between text-[10px] font-bold uppercase tracking-widest text-slate-400">
          <span data-s="label">Chaos Score</span>
          <span data-s="timer" class="font-mono text-sm text-cyan-300">1:00</span>
        </div>
        <div data-s="score" class="font-mono text-3xl font-extrabold leading-tight tabular-nums text-white md:text-4xl">0</div>
        <div class="flex items-center gap-2">
          <span data-s="mult" class="inline-block min-w-[2.2rem] rounded-md bg-slate-800 px-1.5 py-0.5 text-xs font-extrabold text-slate-300">x1</span>
          <div class="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10">
            <div data-s="combo" class="h-full rounded-full bg-gradient-to-r from-amber-400 to-rose-500" style="width:0%"></div>
          </div>
        </div>
        <div data-s="sub" class="mt-1 truncate text-[11px] text-slate-400">&nbsp;</div>
        <div class="mt-1.5 flex items-center gap-1">
          <div class="flex flex-1 overflow-hidden rounded-lg border border-white/10 text-[10px] font-bold uppercase tracking-tight">
            <button data-mode="round" class="flex-1 whitespace-nowrap px-1.5 py-1 transition">60s</button>
            <button data-mode="endless" class="flex-1 whitespace-nowrap px-1.5 py-1 transition">Endless</button>
            <button data-mode="daily" class="flex-1 whitespace-nowrap px-1.5 py-1 transition">Daily</button>
          </div>
          <button data-s="primary" class="shrink-0 rounded-lg bg-cyan-500 px-2.5 py-1 text-[11px] font-bold text-slate-950 transition hover:bg-cyan-400">Start</button>
          <button data-s="board" title="Leaderboard (L)" aria-label="Leaderboard" class="rounded-lg border border-white/10 px-2 py-1 text-[11px] font-bold text-slate-200 transition hover:bg-white/10">Top</button>
          <button data-s="help" title="How scoring works" aria-label="How scoring works" class="rounded-lg border border-white/10 px-2 py-1 text-[11px] font-bold text-slate-200 transition hover:bg-white/10">?</button>
        </div>
      </div>`;
    host.appendChild(this.root);

    const q = <T extends HTMLElement>(n: string) => this.root.querySelector<T>(`[data-s="${n}"]`)!;
    this.scoreEl = q('score');
    this.timerEl = q('timer');
    this.labelEl = q('label');
    this.multEl = q('mult');
    this.comboEl = q('combo');
    this.subEl = q('sub');
    this.primaryBtn = q<HTMLButtonElement>('primary');
    this.panel = q('panel');
    this.root.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach((b) => {
      this.modeBtns[b.dataset.mode!] = b;
      b.addEventListener('click', () => this.cb.onModeChange(b.dataset.mode as ScoreMode));
    });
    this.primaryBtn.addEventListener('click', () => this.cb.onPrimary());
    q('board').addEventListener('click', () => this.cb.onLeaderboard());
    q('help').addEventListener('click', () => this.cb.onHelp());
  }

  private setText(key: string, el: HTMLElement, value: string): void {
    if (this.cache[key] !== value) {
      this.cache[key] = value;
      el.textContent = value;
    }
  }

  private setClass(key: string, el: HTMLElement, value: string): void {
    if (this.cache[key] !== value) {
      this.cache[key] = value;
      el.className = value;
    }
  }

  public update(s: ScoreHudState): void {
    const now = performance.now();
    const dt = Math.min(0.1, (now - this.lastFrame) / 1000);
    this.lastFrame = now;

    this.root.style.display = s.visible ? '' : 'none';
    if (!s.visible) return;

    const target = s.snapshot.total;
    if (target < this.displayed || Math.abs(target - this.displayed) < 1) this.displayed = target;
    else this.displayed += (target - this.displayed) * Math.min(1, dt * 9);
    this.setText('score', this.scoreEl, formatScore(Math.round(this.displayed)));

    const snap = s.snapshot;
    const live = s.state === 'running' && !s.paused;
    this.panel.classList.toggle('score-live', live && snap.multiplier >= 4);

    const label =
      s.mode === 'daily' ? 'Daily challenge' : s.mode === 'endless' ? 'Chaos Score - endless' : 'Chaos Score';
    this.setText('label', this.labelEl, label);

    const timer = snap.timeLeft === null ? fmtTime(snap.elapsed) : fmtTime(snap.timeLeft);
    this.setText('timer', this.timerEl, timer);
    this.timerEl.classList.toggle('text-rose-400', snap.timeLeft !== null && snap.timeLeft <= 10 && s.state === 'running');
    this.timerEl.classList.toggle('text-cyan-300', !(snap.timeLeft !== null && snap.timeLeft <= 10 && s.state === 'running'));

    this.setText('mult', this.multEl, `x${snap.multiplier}`);
    this.setClass(
      'multc',
      this.multEl,
      `inline-block min-w-[2.2rem] rounded-md px-1.5 py-0.5 text-xs font-extrabold ${
        snap.multiplier >= 4
          ? 'bg-rose-500 text-white'
          : snap.multiplier >= 2
            ? 'bg-amber-400 text-slate-950'
            : 'bg-slate-800 text-slate-300'
      }`
    );
    if (snap.multiplier > this.lastMult) {
      this.multEl.classList.remove('combo-pop');
      void this.multEl.offsetWidth;
      this.multEl.classList.add('combo-pop');
    }
    this.lastMult = snap.multiplier;
    this.comboEl.style.width = `${Math.round(snap.comboFill * 100)}%`;

    let sub = '';
    if (s.paused && s.state === 'running') sub = `Scoring paused - ${s.pauseReason}`;
    else if (s.state === 'ready') sub = s.challengeText ?? 'Launch something or press Start';
    else if (s.state === 'finished') sub = 'Run complete';
    else if (s.assisted) sub = 'Assisted - not ranked';
    else if (s.challengeText) sub = s.challengeText;
    else if (s.best !== null) sub = `Best here: ${formatScore(s.best)}`;
    else sub = 'Make something collide';
    this.setText('sub', this.subEl, sub);

    for (const [mode, btn] of Object.entries(this.modeBtns)) {
      const active = mode === s.mode;
      this.setClass(
        `m-${mode}`,
        btn,
        `flex-1 whitespace-nowrap px-1.5 py-1 transition ${active ? 'bg-white/15 text-white' : 'text-slate-400 hover:bg-white/5'}`
      );
    }

    let primary = 'Start';
    if (s.state === 'running') primary = s.mode === 'endless' ? 'End' : 'Restart';
    else if (s.state === 'finished') primary = 'Again';
    this.setText('primary', this.primaryBtn, primary);
  }

  /** Spawn floating +N popups. `toScreen` converts world coordinates to client pixels. */
  public showPopups(popups: Popup[], toScreen: (x: number, y: number) => { x: number; y: number }): void {
    for (const p of popups) {
      const pos = toScreen(p.x, p.y);
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const x = Math.max(40, Math.min(vw - 40, pos.x));
      const y = Math.max(120, Math.min(vh - 40, pos.y));
      const el = document.createElement('div');
      el.className = 'score-popup';
      el.style.left = `${x}px`;
      el.style.top = `${y}px`;
      el.style.color = CATEGORY_COLORS[p.category] ?? '#fff';
      el.style.fontSize = `${TIER_SIZE[p.tier]}px`;
      const mult = p.mult > 1 ? ` <span style="font-size:0.7em;opacity:.85">x${p.mult}</span>` : '';
      const label = p.text ? `<div style="font-size:0.55em;font-weight:700;opacity:.85;letter-spacing:.04em;text-transform:uppercase">${p.text}</div>` : '';
      el.innerHTML = `${label}+${formatScore(p.points)}${mult}`;
      el.style.textAlign = 'center';
      this.canvasHost.appendChild(el);
      el.addEventListener('animationend', () => el.remove());
      setTimeout(() => el.remove(), 2200);
    }
    const all = this.canvasHost.querySelectorAll('.score-popup');
    for (let i = 0; i < all.length - 28; i++) all[i].remove();
  }

  public resetDisplay(): void {
    this.displayed = 0;
    this.lastMult = 1;
  }
}
