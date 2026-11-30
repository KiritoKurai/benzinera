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

