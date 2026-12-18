import { escapeHtml } from '../lib/html';
import { RANK_COLORS } from '../lib/shareCard';
import { isSupabaseConfigured, fetchGlobalScores } from '../lib/supabase';
import { personalBests, topEntries, type SaveResult } from '../lib/scoreStore';
import {
  ENERGY_PER_MT,
  RANK_THRESHOLDS,
  ROUND_SECONDS,
  formatEnergy,
  formatScore,
  type RankName,
  type RunSummary,
  type ScoreMode,
} from '../lib/scoring';
import type { ChallengeInfo } from '../sim/types';

export interface SummaryView {
  summary: RunSummary;
  presetName: string;
  dailyKey: string;
  save: SaveResult | null; // null when the run is not ranked
  assisted: boolean;
  challenge: ChallengeInfo | null;
  name: string;
  canSubmitGlobal: boolean;
}

export interface ScoreModalCallbacks {
  onPlayAgain: () => void;
  onShareImage: (name: string) => Promise<string>;
  onChallengeLink: (name: string) => Promise<string>;
  onSubmitGlobal: (name: string) => Promise<string>;
  onNameChange: (name: string) => void;
}

const CATEGORY_META = [
  { key: 'destruction', label: 'Destruction', color: '#fbbf24' },
  { key: 'energy', label: 'Energy', color: '#38bdf8' },
  { key: 'chaos', label: 'Chaos', color: '#f472b6' },
  { key: 'survival', label: 'Survival', color: '#4ade80' },
] as const;

function rankStyle(rank: RankName): string {
  if (rank === 'Cosmic') {
    return 'background:linear-gradient(90deg,#a78bfa,#22d3ee,#f472b6);color:#0b1020;';
  }
  return `border:1px solid ${RANK_COLORS[rank]};color:${RANK_COLORS[rank]};background:rgba(255,255,255,0.06);`;
}

function rankPill(rank: RankName): string {
  return `<span class="inline-block rounded-full px-3 py-1 text-xs font-extrabold uppercase tracking-widest" style="${rankStyle(rank)}">${rank}</span>`;
}

export class ScoreModal {
  private root: HTMLDivElement;
  private escHandler = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && this.isOpen()) {
      e.stopPropagation();
      this.close();
    }
  };

  constructor(host: HTMLElement, private cb: ScoreModalCallbacks) {
    this.root = document.createElement('div');
    this.root.className = 'fixed inset-0 z-50 hidden items-center justify-center bg-black/70 p-3 backdrop-blur-sm';
    this.root.addEventListener('click', (e) => {
      if (e.target === this.root) this.close();
    });
    host.appendChild(this.root);
    window.addEventListener('keydown', this.escHandler, true);
  }

  public isOpen(): boolean {
    return !this.root.classList.contains('hidden');
  }

  public close(): void {
    this.root.classList.add('hidden');
    this.root.classList.remove('flex');
    this.root.innerHTML = '';
  }

  private open(html: string): HTMLElement {
    this.root.innerHTML = `<div class="modal-rise thin-scroll relative max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-3xl border border-white/10 bg-slate-950/95 p-5 text-slate-100 shadow-2xl">${html}</div>`;
    this.root.classList.remove('hidden');
    this.root.classList.add('flex');
    return this.root.firstElementChild as HTMLElement;
  }

  // ---------------------------------------------------------------- summary

  public showSummary(v: SummaryView): void {
    const s = v.summary;
    const maxCat = Math.max(1, ...CATEGORY_META.map((c) => s[c.key]));
    const bars = CATEGORY_META.map(
      (c) => `
      <div>
        <div class="flex justify-between text-xs"><span class="text-slate-300">${c.label}</span><span class="font-mono text-slate-100">${formatScore(s[c.key])}</span></div>
        <div class="mt-1 h-2 overflow-hidden rounded-full bg-white/10"><div class="h-full rounded-full" style="width:${Math.max(2, (s[c.key] / maxCat) * 100)}%;background:${c.color}"></div></div>
      </div>`
    ).join('');

    const stat = (label: string, value: string) =>
      `<div class="rounded-xl bg-white/5 px-2 py-1.5"><div class="text-[9px] uppercase leading-tight tracking-wide text-slate-400">${label}</div><div class="font-mono text-xs font-bold text-slate-100">${value}</div></div>`;

    const stats = [
      stat('Biggest hit', formatEnergy(s.biggestImpact)),
      stat('Collisions', formatScore(s.collisions)),
      stat('Stars lost', String(s.starsDestroyed)),
      stat('Planets lost', String(s.planetsDestroyed)),
      stat('Swallowed', String(s.swallowed)),
      stat('Ejected', String(s.ejected)),
      stat('Near misses', String(s.nearMisses)),
      stat('Best chain', s.bestChain > 0 ? `x${s.bestChain}` : '-'),
    ].join('');

    let banner = '';
    if (v.assisted) {
      banner = `<div class="mt-3 rounded-xl border border-amber-400/30 bg-amber-400/10 px-3 py-2 text-xs text-amber-200">Assisted run (undo, redo or rewind was used). It is not ranked and is not saved to the leaderboards.</div>`;
    } else if (v.save?.isBoardRecord) {
      banner = `<div class="mt-3 rounded-xl border border-fuchsia-400/40 bg-gradient-to-r from-amber-400/20 to-fuchsia-500/20 px-3 py-2 text-center text-sm font-extrabold text-amber-200">New high score</div>`;
    } else if (v.save?.isPresetBest) {
      banner = `<div class="mt-3 rounded-xl border border-cyan-400/30 bg-cyan-400/10 px-3 py-2 text-center text-sm font-bold text-cyan-200">New personal best for ${escapeHtml(v.presetName)}</div>`;
    } else if (v.save && v.save.previousBest !== null) {
      banner = `<div class="mt-3 text-center text-xs text-slate-400">Your best here: ${formatScore(v.save.previousBest)}</div>`;
    }

    let challenge = '';
    if (v.challenge && !v.assisted) {
      const beat = s.total > v.challenge.score;
      const by = v.challenge.by ? escapeHtml(v.challenge.by) : 'the challenger';
      challenge = `<div class="mt-3 rounded-xl border px-3 py-2 text-center text-xs font-bold ${
        beat ? 'border-emerald-400/40 bg-emerald-400/10 text-emerald-200' : 'border-rose-400/30 bg-rose-400/10 text-rose-200'
      }">${beat ? `You beat ${by}'s ${formatScore(v.challenge.score)}` : `${by} scored ${formatScore(v.challenge.score)}. ${formatScore(v.challenge.score - s.total)} to go`}</div>`;
    }

    const next = s.nextRank
      ? `<div class="mt-2 text-center text-[11px] text-slate-400">${formatScore(s.nextRank.at - s.total)} points to ${s.nextRank.name}</div>
         <div class="mx-auto mt-1 h-1.5 w-40 overflow-hidden rounded-full bg-white/10"><div class="h-full rounded-full bg-cyan-400" style="width:${Math.min(100, (s.total / s.nextRank.at) * 100)}%"></div></div>`
      : `<div class="mt-2 text-center text-[11px] text-slate-400">Top rank reached</div>`;

    const modeLabel = s.mode === 'round' ? '60-second round' : s.mode === 'daily' ? `Daily challenge ${v.dailyKey}` : 'Endless run';
    const board = v.save?.position ? `<span class="ml-2 text-xs font-bold text-slate-300">#${v.save.position} locally</span>` : '';

    const el = this.open(`
      <div class="relative">
        <div class="text-center">
          <div class="text-[11px] font-bold uppercase tracking-widest text-slate-400">${modeLabel} - ${escapeHtml(v.presetName)}</div>
          <div class="mt-1 font-mono text-5xl font-extrabold tabular-nums text-white">${formatScore(s.total)}</div>
          <div class="mt-2">${rankPill(s.rank)}${board}</div>
          ${next}
        </div>
        ${banner}${challenge}
        <div class="mt-4 space-y-2.5">${bars}</div>
        <div class="mt-4 grid grid-cols-4 gap-1.5">${stats}</div>
        <div class="mt-4">
          <label class="text-[10px] uppercase tracking-wider text-slate-400" for="score-name">Your name</label>
          <input id="score-name" maxlength="20" value="${escapeHtml(v.name)}" placeholder="Anonymous" class="mt-1 w-full rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm text-white outline-none focus:border-cyan-400" />
        </div>
        <div class="mt-3 grid grid-cols-2 gap-2">
          <button data-act="again" class="rounded-xl bg-cyan-500 px-3 py-2.5 text-sm font-bold text-slate-950 transition hover:bg-cyan-400">Play again</button>
          <button data-act="image" class="rounded-xl border border-white/10 px-3 py-2.5 text-sm font-bold transition hover:bg-white/10">Share score image</button>
          <button data-act="link" class="rounded-xl border border-white/10 px-3 py-2.5 text-sm font-bold transition hover:bg-white/10">Challenge a friend</button>
          <button data-act="board" class="rounded-xl border border-white/10 px-3 py-2.5 text-sm font-bold transition hover:bg-white/10">Leaderboard</button>
          ${v.canSubmitGlobal ? `<button data-act="global" class="col-span-2 rounded-xl border border-fuchsia-400/40 bg-fuchsia-500/10 px-3 py-2.5 text-sm font-bold text-fuchsia-100 transition hover:bg-fuchsia-500/20">Submit to global leaderboard</button>` : ''}
        </div>
        <div data-s="status" class="mt-2 min-h-[1.25rem] text-center text-xs text-slate-400" aria-live="polite"></div>
        <button data-act="close" class="mt-1 w-full rounded-xl px-3 py-2 text-xs font-bold text-slate-400 transition hover:text-white">Close</button>
      </div>`);

    const name = el.querySelector<HTMLInputElement>('#score-name')!;
    const status = el.querySelector<HTMLElement>('[data-s="status"]')!;
    name.addEventListener('change', () => this.cb.onNameChange(name.value));
    name.addEventListener('keydown', (e) => e.stopPropagation());
    name.addEventListener('keyup', (e) => e.stopPropagation());

    const run = async (fn: (n: string) => Promise<string>, busy: string) => {
      status.textContent = busy;
      this.cb.onNameChange(name.value);
      try {
        status.textContent = await fn(name.value);
      } catch {
        status.textContent = 'Something went wrong';
      }
    };
    el.querySelector('[data-act="again"]')!.addEventListener('click', () => {
      this.close();
      this.cb.onPlayAgain();
    });
    el.querySelector('[data-act="image"]')!.addEventListener('click', () => void run(this.cb.onShareImage, 'Drawing card...'));
    el.querySelector('[data-act="link"]')!.addEventListener('click', () => void run(this.cb.onChallengeLink, 'Copying...'));
    el.querySelector('[data-act="global"]')?.addEventListener('click', () => void run(this.cb.onSubmitGlobal, 'Submitting...'));
    el.querySelector('[data-act="board"]')!.addEventListener('click', () => this.showLeaderboard(s.mode, v.dailyKey));
    el.querySelector('[data-act="close"]')!.addEventListener('click', () => this.close());

    if (v.save?.isBoardRecord && !v.assisted) this.confetti(el);
  }

  private confetti(host: HTMLElement): void {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const wrap = document.createElement('div');
    wrap.className = 'pointer-events-none absolute inset-x-0 top-0 h-full overflow-hidden';
    const colors = ['#fbbf24', '#38bdf8', '#f472b6', '#4ade80', '#a78bfa'];
    for (let i = 0; i < 36; i++) {
      const bit = document.createElement('div');
      bit.className = 'confetti-bit';
      bit.style.left = `${Math.random() * 100}%`;
      bit.style.background = colors[i % colors.length];
      bit.style.animationDelay = `${Math.random() * 0.6}s`;
      bit.style.animationDuration = `${1.8 + Math.random() * 1.2}s`;
      wrap.appendChild(bit);
    }
    host.insertBefore(wrap, host.firstChild);
    setTimeout(() => wrap.remove(), 4000);
  }

  // ------------------------------------------------------------ leaderboard

  public showLeaderboard(initialMode: ScoreMode = 'round', dailyKey: string): void {
    let mode: ScoreMode = initialMode;
    let source: 'local' | 'global' = 'local';
    const global = isSupabaseConfigured;

    const el = this.open('<div data-s="body"></div>');
    const body = el.querySelector<HTMLElement>('[data-s="body"]')!;
    let token = 0;

    const row = (i: number, name: string, score: number, rank: string, sub: string) => `
      <div class="flex items-center gap-3 rounded-xl bg-white/5 px-3 py-2">
        <div class="w-5 text-center font-mono text-xs text-slate-400">${i + 1}</div>
        <div class="min-w-0 flex-1"><div class="truncate text-sm font-bold text-slate-100">${escapeHtml(name || 'Anonymous')}</div><div class="truncate text-[11px] text-slate-400">${escapeHtml(sub)}</div></div>
        <div class="text-right"><div class="font-mono text-sm font-bold text-white">${formatScore(score)}</div><div class="text-[10px] font-bold uppercase" style="color:${RANK_COLORS[rank as RankName] ?? '#94a3b8'}">${escapeHtml(rank)}</div></div>
      </div>`;

    const render = async () => {
      const my = ++token;
      const tab = (m: ScoreMode, label: string) =>
        `<button data-tab="${m}" class="flex-1 rounded-lg px-2 py-1.5 text-xs font-bold ${m === mode ? 'bg-white/15 text-white' : 'text-slate-400 hover:bg-white/5'}">${label}</button>`;
      const src = global && mode !== 'endless'
        ? `<div class="mt-2 flex overflow-hidden rounded-lg border border-white/10 text-[11px] font-bold">
             <button data-src="local" class="flex-1 px-2 py-1 ${source === 'local' ? 'bg-white/15 text-white' : 'text-slate-400'}">On this device</button>
             <button data-src="global" class="flex-1 px-2 py-1 ${source === 'global' ? 'bg-white/15 text-white' : 'text-slate-400'}">Global</button>
           </div>`
        : '';
      const head = `
        <div class="flex items-center justify-between"><h2 class="text-lg font-extrabold">Leaderboard</h2><button data-act="close" class="text-xs font-bold text-slate-400 hover:text-white">Close</button></div>
        <div class="mt-3 flex gap-1 rounded-xl border border-white/10 p-1">${tab('round', '60s round')}${tab('endless', 'Endless')}${tab('daily', 'Daily')}</div>
        ${src}`;
      const useGlobal = source === 'global' && mode !== 'endless' && global;
      body.innerHTML = `${head}<div class="mt-3 space-y-1.5" data-s="list"><div class="py-6 text-center text-xs text-slate-400">${useGlobal ? 'Loading...' : ''}</div></div><div data-s="pb"></div>`;
      bind();

      const list = body.querySelector<HTMLElement>('[data-s="list"]')!;
      if (useGlobal) {
        const rows = await fetchGlobalScores(mode as 'round' | 'daily', dailyKey, 10);
        if (my !== token) return;
        if (!rows) list.innerHTML = '<div class="py-6 text-center text-xs text-slate-400">Global leaderboard is unavailable right now.</div>';
        else if (!rows.length) list.innerHTML = '<div class="py-6 text-center text-xs text-slate-400">No global scores yet. Be the first.</div>';
        else list.innerHTML = rows.map((r, i) => row(i, r.player_name, r.score, r.rank, r.preset_id)).join('');
      } else {
        const entries = topEntries(mode, 10, dailyKey);
        list.innerHTML = entries.length
          ? entries.map((e, i) => row(i, e.name, e.score, e.rank, `${e.presetName} - ${new Date(e.date).toLocaleDateString('en-GB')}`)).join('')
          : '<div class="py-6 text-center text-xs text-slate-400">No scores yet. Play a run to get on the board.</div>';
        const pb = personalBests(mode);
        if (pb.length) {
          body.querySelector('[data-s="pb"]')!.innerHTML = `
            <div class="mt-4 text-[10px] font-bold uppercase tracking-widest text-slate-400">Personal bests by scenario</div>
            <div class="mt-1.5 space-y-1">${pb
              .slice(0, 12)
              .map(
                (p) =>
                  `<div class="flex justify-between text-xs"><span class="text-slate-300">${escapeHtml(p.presetName)}</span><span class="font-mono text-slate-100">${formatScore(p.score)}</span></div>`
              )
              .join('')}</div>`;
        }
      }
    };

    const bind = () => {
      body.querySelectorAll<HTMLElement>('[data-tab]').forEach((b) =>
        b.addEventListener('click', () => {
          mode = b.dataset.tab as ScoreMode;
          if (mode === 'endless') source = 'local';
          void render();
        })
      );
      body.querySelectorAll<HTMLElement>('[data-src]').forEach((b) =>
        b.addEventListener('click', () => {
          source = b.dataset.src as 'local' | 'global';
          void render();
        })
      );
      body.querySelector('[data-act="close"]')?.addEventListener('click', () => this.close());
    };

    void render();
  }

  // ------------------------------------------------------------------- help

  public showHelp(): void {
    const mt = (ENERGY_PER_MT / 1000).toFixed(0);
    const ranks = (m: ScoreMode) =>
      RANK_THRESHOLDS[m]
        .slice(1)
        .map((r) => `${r.name} ${formatScore(r.at)}`)
        .join(', ');
    const el = this.open(`
      <div class="flex items-center justify-between"><h2 class="text-lg font-extrabold">How Chaos Score works</h2><button data-act="close" class="text-xs font-bold text-slate-400 hover:text-white">Close</button></div>
      <p class="mt-2 text-xs text-slate-300">Your score is the sum of four categories. A round lasts ${ROUND_SECONDS} seconds of unpaused play, which keeps scores comparable.</p>
      <div class="mt-3 space-y-2 text-xs text-slate-300">
        <div><span class="font-bold text-amber-300">Destruction.</span> Collisions that you cause. Nearby impacts in the same 0.3 second burst are pooled and pay roughly half the square root of their total energy, plus bonuses for destroying planets, stars, neutron stars and black holes. Hits between bodies you never touched count for only 5%.</div>
        <div><span class="font-bold text-sky-300">Energy.</span> Rewards your single biggest impact (shown in megatons, where 1 Mt = ${mt},000 energy units) and the peak kinetic energy in the system.</div>
        <div><span class="font-bold text-pink-300">Chaos.</span> Slingshot ejections, near misses between fast bodies, long collision chains, and time spent in Chaotic or Falling Apart states.</div>
        <div><span class="font-bold text-green-300">Survival.</span> A small trickle for every second at least two bodies are still alive.</div>
        <div><span class="font-bold text-rose-300">Combo.</span> Back to back big impacts raise a multiplier from x1 up to x6 for Destruction and Chaos. It decays after 2 seconds of quiet.</div>
      </div>
      <div class="mt-3 rounded-xl bg-white/5 px-3 py-2 text-xs text-slate-300">
        <div class="font-bold text-slate-100">Fair play</div>
        Spamming tiny collisions is rate-limited, so one huge bang beats a hundred pebbles. Scoring pauses while the sim is paused, rewound, in time-lapse or running faster than 2x. Undo and rewind make a run assisted and unranked.
      </div>
      <div class="mt-3 text-xs text-slate-400">
        <div>Round and daily ranks: ${ranks('round')}.</div>
        <div>Endless ranks: ${ranks('endless')}.</div>
      </div>
      <div class="mt-3 text-xs text-slate-400">Daily challenge: everyone gets the same seeded universe each UTC day. Shortcuts: Enter start or restart, E end run, L leaderboard.</div>`);
    el.querySelector('[data-act="close"]')!.addEventListener('click', () => this.close());
  }
}
