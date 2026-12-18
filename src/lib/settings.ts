import type { ThemeId } from './themes';

export type QualityLevel = 'low' | 'medium' | 'high';
export type BoundaryMode = 'bounce' | 'wrap' | 'open';

export interface AppSettings {
  theme: ThemeId;
  quality: QualityLevel;
  soundEnabled: boolean;
  volume: number;
  ambientMusic: boolean;
  boundaryMode: BoundaryMode;
  hawkingEvaporation: boolean;
  showTutorialDone: boolean;
  scoreMode: 'round' | 'endless';
}

const SETTINGS_KEY = 'orbit_chaos_settings_v2';

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'deep-space',
  quality: 'high',
  soundEnabled: true,
  volume: 0.45,
  ambientMusic: true,
  boundaryMode: 'bounce',
  hawkingEvaporation: false,
  showTutorialDone: false,
  scoreMode: 'round',
};

export function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: AppSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors
  }
}

export function getQualityCaps(quality: QualityLevel): {
  maxBodies: number;
  maxParticles: number;
  starCount: number;
  glowEnabled: boolean;
  playpitScale: number;
} {
  if (quality === 'low') {
    return {
      maxBodies: 70,
      maxParticles: 120,
      starCount: 70,
      glowEnabled: false,
      playpitScale: 0.65,
    };
  }
  if (quality === 'medium') {
    return {
      maxBodies: 130,
      maxParticles: 280,
      starCount: 150,
      glowEnabled: true,
      playpitScale: 0.85,
    };
  }
  return {
    maxBodies: 220,
    maxParticles: 520,
    starCount: 240,
    glowEnabled: true,
    playpitScale: 1.0,
  };
}
