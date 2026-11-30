/**
 * Horari del Ministeri (text lliure) -> estat «obert ara».
 * Format habitual: "L-V: 06:00-22:00; S-D: 07:00-22:00", "L-D: 24H", trams amb " y ".
 * Si el text no cobreix tots els dies de la setmana o no s'entén, l'estat és 'unknown':
 * mai afirmem obert/tancat sense estar-ne segurs.
 */
const DAYS = ['L', 'M', 'X', 'J', 'V', 'S', 'D']; // dilluns = 0

export interface OpenState {
  state: 'open' | 'closed' | 'unknown';
  is24h: boolean;
  /** Text curt: "Obert fins a les 22:00", "Tancat · obre a les 07:00", "Obert 24 h" */
  label: string;
}

type Span = [number, number]; // minuts des de 00:00

function toMin(s: string): number | null {
  const m = s.trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return null;
  return Number(m[1]) * 60 + Number(m[2]);
}

export function parseSchedule(h: string): Span[][] | null {
  const txt = (h || '').trim();
  if (!txt) return null;
  const week: (Span[] | undefined)[] = new Array(7).fill(undefined);
  for (const part of txt.split(';')) {
    const p = part.trim();
    if (!p) continue;
    const m = p.match(/^([LMXJVSD])(?:\s*-\s*([LMXJVSD]))?\s*:\s*(.+)$/i);
    if (!m) return null;
    const a = DAYS.indexOf(m[1].toUpperCase());
    const b = m[2] ? DAYS.indexOf(m[2].toUpperCase()) : a;
    const spans: Span[] = [];
    if (/^24\s*h$/i.test(m[3].trim())) spans.push([0, 1440]);
    else {
      for (const t of m[3].split(/\s+y\s+|\s*\/\s*/i)) {
        const r = t.match(/^\s*(\d{1,2}:\d{2})\s*-\s*(\d{1,2}:\d{2})\s*$/);
        if (!r) return null;
        const s = toMin(r[1]);
        let e = toMin(r[2]);
        if (s === null || e === null) return null;
        if (e === 0 || e === 23 * 60 + 59) e = 1440;
        if (e <= s) return null; // trams que passen de mitjanit: no ho interpretem
        spans.push([s, e]);
      }
    }
    for (let i = a; ; i = (i + 1) % 7) {
      week[i] = spans;
      if (i === b) break;
    }
  }
  if (week.some((d) => d === undefined)) return null; // dies sense dades: no endevinem
  return week as Span[][];
}

const hhmm = (m: number) => `${String(Math.floor((m % 1440) / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

export function openState(horario: string, now: Date = new Date()): OpenState {
  const week = parseSchedule(horario);
  const unknown: OpenState = { state: 'unknown', is24h: /24\s*h/i.test(horario || ''), label: '' };
  if (!week) return unknown;
  const is24h = week.every((d) => d.length === 1 && d[0][0] === 0 && d[0][1] === 1440);
  if (is24h) return { state: 'open', is24h: true, label: 'Obert 24 h' };
  const day = (now.getDay() + 6) % 7;
  const t = now.getHours() * 60 + now.getMinutes();
  const today = week[day];
  const cur = today.find(([s, e]) => t >= s && t < e);
  if (cur) {
    // si el tram acaba a mitjanit i el dia següent comença a 00:00, continua obert
    let end = cur[1];
    if (end === 1440) {
      const next = week[(day + 1) % 7];
      if (next.length && next[0][0] === 0) end = 1440 + next[0][1];
    }
    return { state: 'open', is24h: false, label: `Obert fins a les ${hhmm(end)}` };
  }
  const later = today.find(([s]) => s > t);
  if (later) return { state: 'closed', is24h: false, label: `Tancat · obre a les ${hhmm(later[0])}` };
  for (let k = 1; k <= 7; k++) {
    const d = week[(day + k) % 7];
    if (d.length) return { state: 'closed', is24h: false, label: `Tancat · obre ${k === 1 ? 'demà' : 'd\'aquí ' + k + ' dies'} a les ${hhmm(d[0][0])}` };
  }
  return { state: 'closed', is24h: false, label: 'Tancat' };
}
