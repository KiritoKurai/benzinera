import type { PricedStation } from './discounts';
import type { LatLon, SavedRoute } from './types';
import { distToPolylineKm, haversineKm } from './geo';

export interface PricedWithDist extends PricedStation {
  distKm: number;
}

export interface Suggestion {
  station: PricedStation;
  kind: 'prop' | 'ruta';
  routeName?: string;
  detourKm: number; // distància aproximada (línia recta a casa o al corredor de la ruta)
  grossSaving: number; // € estalviats al dipòsit vs. referència, SENSE descomptar el trajecte
}

export interface SuggestionOpts {
  fillLitres: number; // litres del dipòsit/ompliment habitual
  corridorKm: number;
}

/**
 * Millors parades: estacions properes o al corredor de rutes amb estalvi BRUT
 * (estalvi al dipòsit vs. la referència, SENSE estimar el cost del trajecte: no
 * tenim el desviament per carretera i una estimació en línia recta seria enganyosa).
 * Filtre: més barata que la referència, estalvi brut >= 50 cts/dipòsit, dins del
 * corredor si és de ruta o a <= 40 km si és parada exprés. Ordena per estalvi brut.
 * La referència és la mitjana del voltant (8 km).
 */
export function bestStops(
  priced: PricedStation[],
  center: LatLon,
  routes: SavedRoute[],
  refAvg: number | null,
  opts: SuggestionOpts,
): Suggestion[] {
  if (refAvg === null) return [];
  const out: Suggestion[] = [];
  const seen = new Set<string>();
  for (const s of priced) {
    if (s.effectivePrice >= refAvg - 0.001) continue;
    const dHome = haversineKm(center, s);
    // desviament respecte a la ruta més propera que passi pel corredor
    let bestDetour = dHome; // anar-hi expressament des de casa
    let routeName: string | undefined;
    let kind: 'prop' | 'ruta' = 'prop';
    for (const r of routes) {
      if (r.geometry.length < 2) continue;
      const d = distToPolylineKm(s, r.geometry);
      if (d <= opts.corridorKm && d < bestDetour) {
        bestDetour = d;
        routeName = r.name;
        kind = 'ruta';
      }
    }
    if (dHome > 40 && kind === 'prop') continue; // no suggereix anar exprés molt lluny
    const gross = (refAvg - s.effectivePrice) * opts.fillLitres;
    if (gross < 0.5) continue; // menys de 50 cts bruts al dipòsit: soroll
    if (seen.has(s.id)) continue;
    seen.add(s.id);
    out.push({ station: s, kind, routeName, detourKm: kind === 'ruta' ? bestDetour : dHome, grossSaving: gross });
  }
  return out.sort((a, b) => b.grossSaving - a.grossSaving);
}
