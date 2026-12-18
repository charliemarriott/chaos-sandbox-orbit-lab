import type { SandboxSnapshot } from '../sim/types';

export interface SavedSandboxRecord {
  id: string;
  title: string;
  mode: 'nbody' | 'pendulum';
  snapshot: SandboxSnapshot;
  created_at: string;
}

const LOCAL_STORAGE_KEY = 'orbit_chaos_saved_builds_v1';

export function encodeSnapshotToHash(snapshot: SandboxSnapshot): string {
  const json = JSON.stringify(snapshot);
  const bytes = new TextEncoder().encode(json);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return `#state=${btoa(binary)}`;
}

export function decodeSnapshotFromHash(hash: string): SandboxSnapshot | null {
  if (!hash || !hash.startsWith('#state=')) return null;
  try {
    const encoded = hash.slice('#state='.length);
    const binary = atob(encoded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    const json = new TextDecoder().decode(bytes);
    const parsed = JSON.parse(json) as SandboxSnapshot;
    if (parsed && parsed.version === 1 && parsed.config && parsed.mode) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export function listLocalBuilds(): SavedSandboxRecord[] {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveLocalBuild(
  title: string,
  snapshot: SandboxSnapshot
): SavedSandboxRecord {
  const builds = listLocalBuilds();
  const record: SavedSandboxRecord = {
    id: `local-${Date.now().toString(36)}`,
    title: title.trim() || 'Untitled Sandbox',
    mode: snapshot.mode,
    snapshot,
    created_at: new Date().toISOString(),
  };
  const updated = [record, ...builds].slice(0, 30);
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(updated));
  } catch {
    // Ignore storage quota errors
  }
  return record;
}

export function deleteLocalBuild(id: string): void {
  const builds = listLocalBuilds().filter((b) => b.id !== id);
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(builds));
  } catch {
    // Ignore storage quota errors
  }
}
