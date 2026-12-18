import type { RankName, ScoreMode } from './scoring';

export interface ScoreEntry {
  id: string;
  score: number;
  mode: ScoreMode;
  presetId: string;
  presetName: string;
  rank: RankName;
  date: string; // ISO timestamp
  dailyKey?: string;
  name: string;
  biggestImpact: number;
  collisions: number;
  breakdown: { destruction: number; energy: number; chaos: number; survival: number };
}

export interface SaveResult {
  entry: ScoreEntry;
  /** Highest score ever for this leaderboard (mode, or the day for daily). */
  isBoardRecord: boolean;
  /** Highest score for this specific preset in this mode. */
  isPresetBest: boolean;
  /** 1-based position on the local leaderboard, or null if it did not make the top 10. */
  position: number | null;
  previousBest: number | null;
}

const SCORES_KEY = 'orbit_chaos_scores_v1';
const NAME_KEY = 'orbit_chaos_player_v1';
const MAX_PER_BOARD = 60;

function readAll(): ScoreEntry[] {
  try {
    const raw = localStorage.getItem(SCORES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as ScoreEntry[]) : [];
  } catch {
    return [];
  }
}

function writeAll(entries: ScoreEntry[]): void {
  try {
    localStorage.setItem(SCORES_KEY, JSON.stringify(entries));
  } catch {
    // Ignore storage quota errors
  }
}

export function getPlayerName(): string {
  try {
    return localStorage.getItem(NAME_KEY) ?? '';
  } catch {
    return '';
  }
}

export function setPlayerName(name: string): void {
  try {
    localStorage.setItem(NAME_KEY, name.trim().slice(0, 20));
  } catch {
    // ignore
  }
}

function sameBoard(a: Pick<ScoreEntry, 'mode' | 'dailyKey'>, b: Pick<ScoreEntry, 'mode' | 'dailyKey'>): boolean {
  if (a.mode !== b.mode) return false;
  return a.mode !== 'daily' || a.dailyKey === b.dailyKey;
}

export function topEntries(mode: ScoreMode, limit = 10, dailyDate?: string): ScoreEntry[] {
  return readAll()
    .filter((e) => e.mode === mode && (mode !== 'daily' || e.dailyKey === dailyDate))
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}

export function bestFor(mode: ScoreMode, presetId: string, dailyDate?: string): number | null {
  const scores = readAll()
    .filter((e) => e.mode === mode && e.presetId === presetId && (mode !== 'daily' || e.dailyKey === dailyDate))
    .map((e) => e.score);
  return scores.length ? Math.max(...scores) : null;
}

/** Personal best per preset for a mode, highest first. */
export function personalBests(mode: ScoreMode): Array<{ presetId: string; presetName: string; score: number; rank: RankName }> {
  const best = new Map<string, ScoreEntry>();
  for (const e of readAll()) {
    if (e.mode !== mode) continue;
    const prev = best.get(e.presetId);
    if (!prev || e.score > prev.score) best.set(e.presetId, e);
  }
  return [...best.values()]
    .sort((a, b) => b.score - a.score)
    .map((e) => ({ presetId: e.presetId, presetName: e.presetName, score: e.score, rank: e.rank }));
}

export function saveEntry(entry: Omit<ScoreEntry, 'id'>): SaveResult {
  const all = readAll();
  const full: ScoreEntry = { ...entry, id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}` };

  const board = all.filter((e) => sameBoard(e, full));
  const boardBest = board.length ? Math.max(...board.map((e) => e.score)) : null;
  const presetScores = board.filter((e) => e.presetId === full.presetId).map((e) => e.score);
  const presetBest = presetScores.length ? Math.max(...presetScores) : null;

  const nextBoard = [...board, full].sort((a, b) => b.score - a.score).slice(0, MAX_PER_BOARD);
  const others = all.filter((e) => !sameBoard(e, full));
  writeAll([...others, ...nextBoard]);

  const idx = nextBoard.findIndex((e) => e.id === full.id);
  return {
    entry: full,
    isBoardRecord: full.score > 0 && (boardBest === null || full.score > boardBest),
    isPresetBest: full.score > 0 && (presetBest === null || full.score > presetBest),
    position: idx >= 0 && idx < 10 ? idx + 1 : null,
    previousBest: presetBest,
  };
}

export function renameEntry(id: string, name: string): void {
  const all = readAll();
  const hit = all.find((e) => e.id === id);
  if (!hit) return;
  hit.name = name.trim().slice(0, 20) || 'Anonymous';
  writeAll(all);
}
