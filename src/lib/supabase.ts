import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { SandboxSnapshot } from '../sim/types';
import type { SavedSandboxRecord } from './storage';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const isSupabaseConfigured = Boolean(
  supabaseUrl &&
    supabaseUrl.trim().length > 0 &&
    supabaseAnonKey &&
    supabaseAnonKey.trim().length > 0
);

let client: SupabaseClient | null = null;

function getClient(): SupabaseClient | null {
  if (!isSupabaseConfigured) return null;
  if (!client) {
    client = createClient(supabaseUrl!.trim(), supabaseAnonKey!.trim());
  }
  return client;
}

export async function saveSandboxToSupabase(
  title: string,
  snapshot: SandboxSnapshot
): Promise<{ id: string } | { error: string }> {
  const sb = getClient();
  if (!sb) return { error: 'Supabase is not configured' };

  try {
    const { data, error } = await sb
      .from('sandboxes')
      .insert({
        title: title.trim() || 'Untitled Sandbox',
        mode: snapshot.mode,
        snapshot,
      })
      .select('id')
      .single();

    if (error || !data) {
      return { error: error?.message ?? 'Failed to save sandbox' };
    }
    return { id: String(data.id) };
  } catch (err) {
    return { error: err instanceof Error ? err.message : 'Network error' };
  }
}

export async function loadSandboxFromSupabase(
  id: string
): Promise<SavedSandboxRecord | null> {
  const sb = getClient();
  if (!sb) return null;

  try {
    const { data, error } = await sb
      .from('sandboxes')
      .select('id, title, mode, snapshot, created_at')
      .eq('id', id)
      .single();

    if (error || !data) return null;
    return data as SavedSandboxRecord;
  } catch {
    return null;
  }
}

export async function listRecentSandboxes(
  limit: number = 20
): Promise<SavedSandboxRecord[]> {
  const sb = getClient();
  if (!sb) return [];

  try {
    const { data, error } = await sb
      .from('sandboxes')
      .select('id, title, mode, snapshot, created_at')
      .order('created_at', { ascending: false })
      .limit(limit);

    if (error || !data) return [];
    return data as SavedSandboxRecord[];
  } catch {
    return [];
  }
}

// ---------------------------------------------------------------------------
// Global leaderboard (optional, requires the `scores` table from supabase/schema.sql)
// ---------------------------------------------------------------------------

export interface GlobalScoreRow {
  id: string;
  player_name: string;
  score: number;
  mode: 'round' | 'daily';
  preset_id: string;
  daily_key: string | null;
  rank: string;
  biggest_impact: number;
  created_at: string;
}

export const MAX_GLOBAL_SCORE = 200_000;

export async function submitGlobalScore(row: {
  name: string;
  score: number;
  mode: 'round' | 'daily';
  presetId: string;
  dailyKey?: string;
  rank: string;
  biggestImpact: number;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const sb = getClient();
  if (!sb) return { ok: false, error: 'Global leaderboard is not configured' };
  const name = row.name.trim().slice(0, 20);
  if (!name) return { ok: false, error: 'Enter a name first' };
  if (!Number.isFinite(row.score) || row.score < 0 || row.score > MAX_GLOBAL_SCORE) {
    return { ok: false, error: 'Score rejected' };
  }
  try {
    const { error } = await sb.from('scores').insert({
      player_name: name,
      score: Math.round(row.score),
      mode: row.mode,
      preset_id: row.presetId.slice(0, 40),
      daily_key: row.mode === 'daily' ? (row.dailyKey ?? null) : null,
      rank: row.rank,
      biggest_impact: Math.max(0, Math.min(1e11, row.biggestImpact)),
    });
    if (error) return { ok: false, error: error.message };
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Network error' };
  }
}

export async function fetchGlobalScores(
  mode: 'round' | 'daily',
  dailyKey?: string,
  limit = 10
): Promise<GlobalScoreRow[] | null> {
  const sb = getClient();
  if (!sb) return null;
  try {
    let query = sb
      .from('scores')
      .select('id, player_name, score, mode, preset_id, daily_key, rank, biggest_impact, created_at')
      .eq('mode', mode)
      .order('score', { ascending: false })
      .limit(limit);
    if (mode === 'daily' && dailyKey) query = query.eq('daily_key', dailyKey);
    const { data, error } = await query;
    if (error || !data) return null;
    return data as GlobalScoreRow[];
  } catch {
    return null;
  }
}
