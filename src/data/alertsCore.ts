import type { Station } from './types';

export const MIN_DROP_EUR = 0.01; // 1 c/l

export interface Drop { id: string; name: string; municipio: string; from: number; to: number; fuelName: string }

/** Pura i provada: baixades de preu >= minDrop respecte l'últim preu vist de cada favorita. */
export function findDrops(
  prev: Record<string, number>,
  stations: Station[],
  favs: string[],
  fuelId: string,
  fuelName: string,
  minDrop = MIN_DROP_EUR,
): { drops: Drop[]; next: Record<string, number> } {
  const next = { ...prev };
  const drops: Drop[] = [];
  const favSet = new Set(favs);
  for (const s of stations) {
    if (!favSet.has(s.id)) continue;
    const k = `${fuelId}:${s.id}`;
    const before = prev[k];
    if (before !== undefined && before - s.price >= minDrop - 1e-9) {
      drops.push({ id: s.id, name: s.rotulo, municipio: s.municipio, from: before, to: s.price, fuelName });
    }
    next[k] = s.price;
  }
  return { drops, next };
}

const f3 = (n: number) => n.toFixed(3).replace('.', ',');

export function dropMessage(d: Drop): { title: string; body: string } {
  const cts = Math.round((d.from - d.to) * 1000) / 10;
  return {
    title: `${d.name} ha baixat ${String(cts).replace('.', ',')} c/l`,
    body: `${d.fuelName}: ${f3(d.from)} → ${f3(d.to)} €/l a ${d.municipio}. Preu oficial del Ministeri.`,
  };
}


// ---- Alertes intel·ligents ----

export interface ThresholdHit { id: string; name: string; municipio: string; price: number; threshold: number; fuelName: string }

/** Favorites que acaben de baixar per sota del llindar (abans hi eren per sobre). Pura. */
export function findThresholdHits(
  prev: Record<string, number>,
  stations: Station[],
  favs: string[],
  fuelId: string,
  fuelName: string,
  threshold: number | undefined,
): ThresholdHit[] {
  if (!threshold || threshold <= 0) return [];
  const favSet = new Set(favs);
  const out: ThresholdHit[] = [];
  for (const s of stations) {
    if (!favSet.has(s.id)) continue;
    const before = prev[`${fuelId}:${s.id}`];
    if (before !== undefined && before > threshold && s.price <= threshold) {
      out.push({ id: s.id, name: s.rotulo, municipio: s.municipio, price: s.price, threshold, fuelName });
    }
  }
  return out;
}

export function thresholdMessage(h: ThresholdHit): { title: string; body: string } {
  return {
    title: `${h.name} ja és a ${f3(h.price)} €/l`,
    body: `Ha baixat per sota del teu límit de ${f3(h.threshold)} €/l (${h.fuelName}, ${h.municipio}).`,
  };
}

/**
 * «Bon dia per omplir»: el preu mitjà de les teves favorites avui és ≥ 2 c/l per sota de la mitjana
 * dels 7 dies anteriors (amb almenys 4 dies d'històric). Retorna l'avís o null, i l'històric nou.
 */
export function goodDayCheck(
  history: Record<string, number>, // 'yyyy-mm-dd' -> mitjana
  todayKey: string,
  todayAvg: number,
  minDiff = 0.02,
): { diff: number | null; next: Record<string, number> } {
  const next = { ...history, [todayKey]: todayAvg };
  const prevDays = Object.keys(next)
    .filter((k) => k < todayKey)
    .sort()
    .slice(-7);
  // poda: 30 dies
  const keep = Object.keys(next).sort().slice(-30);
  const pruned = Object.fromEntries(keep.map((k) => [k, next[k]]));
  if (prevDays.length < 4) return { diff: null, next: pruned };
  const base = prevDays.reduce((a, k) => a + next[k], 0) / prevDays.length;
  const diff = base - todayAvg;
  return { diff: diff >= minDiff ? diff : null, next: pruned };
}
