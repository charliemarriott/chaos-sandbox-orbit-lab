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
