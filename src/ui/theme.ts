export interface Theme {
  id: 'A' | 'B';
  name: string;
  bg: string;
  card: string;
  cardBorder: string;
  text: string;
  textSoft: string;
  accent: string; // color principal (preu bo, CTA)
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
    accentOn: '#062b2b',
    chip: 'rgba(13,33,51,0.85)',
    chipOn: '#38bdf8',
    pillBg: 'rgba(13,33,51,0.92)',
    pillText: '#dff6ff',
    pillCheapBg: '#5eead4',
    pillCheapText: '#062b2b',
    routeLine: '#38bdf8',
    mapStyle: 'https://tiles.openfreemap.org/styles/dark',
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
    accentOn: '#ffffff',
    chip: '#fffdf8',
    chipOn: '#3d2f24',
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
