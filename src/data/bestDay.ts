import type { OfficialPoint } from './ministerio';

const NAMES = ['diumenge', 'dilluns', 'dimarts', 'dimecres', 'dijous', 'divendres', 'dissabte'];

export interface BestDay {
  day: string; // nom del dia de la setmana
  diffCts: number; // diferència mitjana en cèntims/l vs. la mitjana de tots els dies (negatiu = més barat)
  days: number; // dies amb dades usats
}

/**
 * Dia de la setmana amb el preu mitjà més baix en l'històric oficial.
 * Només amb prou mostra (>= 10 dies amb preu, cada dia de la setmana vist >= 1 cop i el millor >= 2 cops)
 * i una diferència >= 0,5 c/l; si no, retorna null: millor no donar-lo que inventar-lo.
 */
export function bestDayToFill(points: OfficialPoint[]): BestDay | null {
  const pts = points.filter((p) => Number.isFinite(p.price) && /^\d\d\/\d\d\/\d{4}$/.test(p.day));
  if (pts.length < 10) return null;
  const by = new Map<number, number[]>();
  for (const p of pts) {
    const [d, m, y] = p.day.split('/').map(Number);
    const wd = new Date(y, m - 1, d).getDay();
    by.set(wd, [...(by.get(wd) ?? []), p.price]);
  }
  if (by.size < 7) return null;
  const all = pts.reduce((a, p) => a + p.price, 0) / pts.length;
  let best: { wd: number; avg: number; n: number } | null = null;
  for (const [wd, arr] of by) {
    const avg = arr.reduce((a, b) => a + b, 0) / arr.length;
    if (!best || avg < best.avg) best = { wd, avg, n: arr.length };
  }
  if (!best || best.n < 2) return null;
  const diff = (best.avg - all) * 100;
  if (diff > -0.5) return null;
  return { day: NAMES[best.wd], diffCts: diff, days: pts.length };
}
