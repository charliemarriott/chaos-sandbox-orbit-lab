export type ThemeId = 'deep-space' | 'neon-synthwave' | 'retro-terminal' | 'minimal-dark';

export interface ThemeDefinition {
  id: ThemeId;
  name: string;
  bgHex: string;
  bgRadialInner: string;
  nebulaColors: [string, string, string];
  gridColor: string;
  accentHex: string;
  secondaryHex: string;
  starTint: string;
  uiSurface: string;
  uiBorder: string;
  textPrimary: string;
  scanlines?: boolean;
}

export const THEMES: Record<ThemeId, ThemeDefinition> = {
  'deep-space': {
    id: 'deep-space',
    name: 'Deep Space',
    bgHex: '#06080d',
    bgRadialInner: 'rgba(15, 23, 42, 0.55)',
    nebulaColors: ['rgba(56, 189, 248, 0.08)', 'rgba(129, 140, 248, 0.07)', 'rgba(244, 114, 182, 0.05)'],
    gridColor: 'rgba(148, 163, 184, 0.06)',
    accentHex: '#38bdf8',
    secondaryHex: '#818cf8',
    starTint: '#e2e8f0',
    uiSurface: 'rgba(6, 10, 20, 0.82)',
    uiBorder: 'rgba(255, 255, 255, 0.12)',
    textPrimary: '#f1f5f9',
  },
  'neon-synthwave': {
    id: 'neon-synthwave',
    name: 'Neon Synthwave',
    bgHex: '#0c041a',
    bgRadialInner: 'rgba(88, 28, 135, 0.45)',
    nebulaColors: ['rgba(236, 72, 153, 0.12)', 'rgba(34, 211, 238, 0.10)', 'rgba(168, 85, 247, 0.09)'],
    gridColor: 'rgba(236, 72, 153, 0.09)',
    accentHex: '#f472b6',
    secondaryHex: '#22d3ee',
    starTint: '#f5d0fe',
    uiSurface: 'rgba(22, 8, 42, 0.84)',
    uiBorder: 'rgba(244, 114, 182, 0.25)',
    textPrimary: '#fdf4ff',
  },
  'retro-terminal': {
    id: 'retro-terminal',
    name: 'Retro Terminal',
    bgHex: '#030b04',
    bgRadialInner: 'rgba(20, 83, 45, 0.32)',
    nebulaColors: ['rgba(34, 197, 94, 0.08)', 'rgba(74, 222, 128, 0.05)', 'rgba(16, 185, 129, 0.06)'],
    gridColor: 'rgba(34, 197, 94, 0.10)',
    accentHex: '#4ade80',
    secondaryHex: '#22c55e',
    starTint: '#bbf7d0',
    uiSurface: 'rgba(4, 16, 8, 0.88)',
    uiBorder: 'rgba(74, 222, 128, 0.28)',
    textPrimary: '#dcfce7',
    scanlines: true,
  },
  'minimal-dark': {
    id: 'minimal-dark',
    name: 'Minimal Dark',
    bgHex: '#09090b',
    bgRadialInner: 'rgba(39, 39, 42, 0.38)',
    nebulaColors: ['rgba(255, 255, 255, 0.025)', 'rgba(161, 161, 170, 0.02)', 'rgba(255, 255, 255, 0.02)'],
    gridColor: 'rgba(255, 255, 255, 0.05)',
    accentHex: '#e4e4e7',
    secondaryHex: '#a1a1aa',
    starTint: '#d4d4d8',
    uiSurface: 'rgba(16, 16, 20, 0.85)',
    uiBorder: 'rgba(255, 255, 255, 0.10)',
    textPrimary: '#fafafa',
  },
};

export function applyThemeCssVars(themeId: ThemeId): void {
  const theme = THEMES[themeId] ?? THEMES['deep-space'];
  const root = document.documentElement;
  root.style.setProperty('--lab-bg', theme.bgHex);
  root.style.setProperty('--lab-accent', theme.accentHex);
  root.style.setProperty('--lab-surface', theme.uiSurface);
  root.style.setProperty('--lab-border', theme.uiBorder);
  document.body.style.backgroundColor = theme.bgHex;
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) metaTheme.setAttribute('content', theme.bgHex);
}
