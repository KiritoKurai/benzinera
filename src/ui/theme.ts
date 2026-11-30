import darkStyle from './darkMapStyle.json';
// Estil fosc propi (derivat d'OpenFreeMap dark amb més contrast: carrers, aigua, parcs i edificis distingibles).
export const DARK_MAP_STYLE = JSON.stringify(darkStyle);
export interface Theme {
  id: 'A' | 'B';
  name: string;
  bg: string; // fons de l'app
  card: string; // superfície principal (targetes, fulls)
  surfaceAlt: string; // superfície secundària (inputs, files dins de targetes)
  sheet: string; // full inferior del mapa
  cardBorder: string; // vores subtils
  text: string;
  textSoft: string;
  textFaint: string; // text terciari (notes legals, peus)
  accent: string; // color principal (preu bo, CTA)
  accentSoft: string; // fons tintat amb l'accent (xips actius suaus, destacats)
  accentLine: string; // vora tintada amb l'accent
  warn: string; // avisos: font canviada, caducat, a reconfirmar
  warnSoft: string;
  gold: string; // estalvi
  goldSoft: string;
  accentOn: string; // text sobre accent
  chip: string;
  chipOn: string;
  chipOnText: string;
  overlay: string; // fons enfosquit sota fulls modals
  shadow: string;
  pillBg: string;
  pillText: string;
  pillCheapBg: string;
  pillCheapText: string;
  routeLine: string;
  mapStyle: string; // OpenFreeMap style
  fontHead: string;
  dark: boolean;
}

/** '#rrggbb' + alfa -> 'rgba(...)' (per derivar tints de l'accent). */
export function alpha(hex: string, a: number): string {
  const h = hex.replace('#', '');
  if (h.length !== 6) return hex;
  const n = parseInt(h, 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

const NIT_ACCENT = '#4ade9f';
const DIA_ACCENT = '#e2633c';

export const THEMES: Record<'A' | 'B', Theme> = {
  A: {
    id: 'A',
    name: 'Nit',
    bg: '#0a101c',
    card: '#121b2b',
    surfaceAlt: '#18233a',
    sheet: '#0f1726',
    cardBorder: 'rgba(148,170,204,0.13)',
    text: '#eef3fb',
    textSoft: '#93a3bd',
    textFaint: '#64748b',
    accent: NIT_ACCENT,
    accentSoft: alpha(NIT_ACCENT, 0.12),
    accentLine: alpha(NIT_ACCENT, 0.38),
    warn: '#fbbf6b',
    warnSoft: 'rgba(251,191,107,0.12)',
    gold: '#fcd34d',
    goldSoft: 'rgba(252,211,77,0.10)',
    accentOn: '#052e1c',
    chip: '#151f32',
    chipOn: NIT_ACCENT,
    chipOnText: '#052e1c',
    overlay: 'rgba(3,7,15,0.55)',
    shadow: '#000000',
    pillBg: '#121b2b',
    pillText: '#eef3fb',
    pillCheapBg: NIT_ACCENT,
    pillCheapText: '#052e1c',
    routeLine: '#60a5fa',
    mapStyle: DARK_MAP_STYLE,
    fontHead: 'System',
    dark: true,
  },
  B: {
    id: 'B',
    name: 'Dia càlid',
    bg: '#f6f2eb',
    card: '#ffffff',
    surfaceAlt: '#f4eee4',
    sheet: '#ffffff',
    cardBorder: '#ece3d5',
    text: '#271e16',
    textSoft: '#86705a',
    textFaint: '#ad9a86',
    accent: DIA_ACCENT,
    accentSoft: alpha(DIA_ACCENT, 0.1),
    accentLine: alpha(DIA_ACCENT, 0.32),
    warn: '#c2410c',
    warnSoft: 'rgba(194,65,12,0.08)',
    gold: '#b45309',
    goldSoft: 'rgba(217,119,6,0.09)',
    accentOn: '#ffffff',
    chip: '#ffffff',
    chipOn: DIA_ACCENT,
    chipOnText: '#ffffff',
    overlay: 'rgba(39,30,22,0.32)',
    shadow: '#5b4636',
    pillBg: '#ffffff',
    pillText: '#5b4636',
    pillCheapBg: DIA_ACCENT,
    pillCheapText: '#ffffff',
    routeLine: DIA_ACCENT,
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
  { id: 'menta', name: 'Menta', color: '#059669', onDark: '#4ade9f' },
];

/** Aplica un accent personalitzat sobre un tema base (toca tots els rols derivats). */
export function applyAccent(base: Theme, accentId?: string): Theme {
  const acc = ACCENTS.find((a) => a.id === accentId);
  if (!acc) return base;
  const color = base.dark ? acc.onDark : acc.color;
  return {
    ...base,
    accent: color,
    accentSoft: alpha(color, base.dark ? 0.12 : 0.1),
    accentLine: alpha(color, base.dark ? 0.38 : 0.32),
    chipOn: color,
    chipOnText: base.dark ? '#0a101c' : '#ffffff',
    accentOn: base.dark ? '#0a101c' : '#ffffff',
    pillCheapBg: color,
    routeLine: base.dark ? base.routeLine : color,
  };
}

/** Tema efectiu: mode automàtic = Dia càlid de 7h a 20h, Nit la resta. */
export function resolveTheme(settings: { themeId: 'A' | 'B'; themeAuto?: boolean; accentId?: string }, now = new Date()): Theme {
  const id = settings.themeAuto ? (now.getHours() >= 7 && now.getHours() < 20 ? 'B' : 'A') : settings.themeId;
  return applyAccent(THEMES[id], settings.accentId);
}
