import darkStyle from './darkMapStyle.json';
// Estil fosc propi (derivat d'OpenFreeMap dark amb més contrast: carrers, aigua, parcs i edificis distingibles).
export const DARK_MAP_STYLE = JSON.stringify(darkStyle);
export interface Theme {
  id: 'A' | 'B';
  name: string;
  bg: string;
  card: string;
  cardBorder: string;
  text: string;
  textSoft: string;
  accent: string; // color principal (preu bo, CTA)
  warn: string; // avisos: font canviada, caducat, a reconfirmar
  accentOn: string; // text sobre accent
  chip: string;
  chipOn: string;
  pillBg: string;
  pillText: string;
  pillCheapBg: string;
  pillCheapText: string;
  routeLine: string;
  mapStyle: string; // OpenFreeMap style
  fontHead: string;
  dark: boolean;
}

export const THEMES: Record<'A' | 'B', Theme> = {
  A: {
    id: 'A',
    name: 'Nit',
    bg: '#0a1622',
    card: 'rgba(13,33,51,0.92)',
    cardBorder: 'rgba(125,211,252,0.18)',
    text: '#e2f3ff',
    textSoft: '#8fb8cf',
    accent: '#5eead4',
    warn: '#ffb26b',
    accentOn: '#062b2b',
    chip: 'rgba(13,33,51,0.85)',
    chipOn: '#38bdf8',
    pillBg: 'rgba(13,33,51,0.92)',
    pillText: '#dff6ff',
    pillCheapBg: '#5eead4',
    pillCheapText: '#062b2b',
    routeLine: '#38bdf8',
    mapStyle: DARK_MAP_STYLE,
    fontHead: 'System',
    dark: true,
  },
  B: {
    id: 'B',
    name: 'Dia càlid',
    bg: '#f6efe3',
    card: '#fffdf8',
    cardBorder: '#eee1cb',
    text: '#3d2f24',
    textSoft: '#a58a6f',
    accent: '#e2633c',
    warn: '#c2410c',
    accentOn: '#ffffff',
    chip: '#fffdf8',
    chipOn: '#c94f2b',
    pillBg: '#fffdf8',
    pillText: '#5b4636',
    pillCheapBg: '#e2633c',
    pillCheapText: '#ffffff',
    routeLine: '#e2633c',
    mapStyle: 'https://tiles.openfreemap.org/styles/positron',
    fontHead: 'System',
    dark: false,
  },
};

export interface Accent {
  id: string;
  name: string;
  color: string; // accent principal
  onDark: string; // variant llegible sobre fons fosc
}

export const ACCENTS: Accent[] = [
  { id: 'terracota', name: 'Terracota', color: '#e2633c', onDark: '#ff8a5c' },
  { id: 'ambre', name: 'Ambre', color: '#d97706', onDark: '#fbbf24' },
  { id: 'corall', name: 'Corall', color: '#e11d48', onDark: '#fb7185' },
  { id: 'oceà', name: 'Oceà', color: '#0284c7', onDark: '#38bdf8' },
];

/** Aplica un accent personalitzat sobre un tema base (toca tots els rols derivats). */
export function applyAccent(base: Theme, accentId?: string): Theme {
  const acc = ACCENTS.find((a) => a.id === accentId);
  if (!acc) return base;
  const color = base.dark ? acc.onDark : acc.color;
  return {
    ...base,
    accent: color,
    chipOn: color,
    pillCheapBg: color,
    routeLine: color,
  };
}

/** Tema efectiu: mode automàtic = Dia càlid de 7h a 20h, Nit la resta. */
export function resolveTheme(settings: { themeId: 'A' | 'B'; themeAuto?: boolean; accentId?: string }, now = new Date()): Theme {
  const id = settings.themeAuto ? (now.getHours() >= 7 && now.getHours() < 20 ? 'B' : 'A') : settings.themeId;
  return applyAccent(THEMES[id], settings.accentId);
}
