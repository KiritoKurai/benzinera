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
 * i una diferència >= 1 c/l un cop treta la tendència; si no, retorna null: millor no donar-lo que inventar-lo.
 */
export function bestDayToFill(points: OfficialPoint[]): BestDay | null {
  const pts = points.filter((p) => Number.isFinite(p.price) && /^\d\d\/\d\d\/\d{4}$/.test(p.day));
  if (pts.length < 10) return null;
  // Treu la tendència lineal (si els preus pugen o baixen tot el període, no és un "dia barat"):
  // es comparen els residus de cada dia de la setmana.
  const n = pts.length;
  const xs = pts.map((_, i) => i);
  const mx = (n - 1) / 2;
  const my = pts.reduce((a, p) => a + p.price, 0) / n;
  const slope = xs.reduce((a, x, i) => a + (x - mx) * (pts[i].price - my), 0) / xs.reduce((a, x) => a + (x - mx) ** 2, 0);
  const by = new Map<number, number[]>();
  pts.forEach((p, i) => {
    const [d, m, y] = p.day.split('/').map(Number);
    const wd = new Date(y, m - 1, d).getDay();
    const resid = p.price - (my + slope * (i - mx));
    by.set(wd, [...(by.get(wd) ?? []), resid]);
  });
  if (by.size < 7) return null;
  let best: { wd: number; avg: number; n: number } | null = null;
  for (const [wd, arr] of by) {
    const avg = arr.reduce((a, b) => a + b, 0) / arr.length;
    if (!best || avg < best.avg) best = { wd, avg, n: arr.length };
  }
  if (!best || best.n < 2) return null;
  const diff = best.avg * 100;
  if (diff > -1.0) return null; // menys d'1 c/l: soroll
  return { day: NAMES[best.wd], diffCts: diff, days: pts.length };
}
