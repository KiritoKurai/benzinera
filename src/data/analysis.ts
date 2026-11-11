import type { LatLon, RouteMatch, SavedRoute, Station } from './types';
import { distToPolylineKm, haversineKm } from './geo';

export interface StationWithDist extends Station {
  distKm: number;
}

export function withDistance(stations: Station[], from: LatLon): StationWithDist[] {
  return stations.map((s) => ({ ...s, distKm: haversineKm(from, s) }));
}

/** Mitjana de preu de les estacions dins d'un radi del punt donat. */
export function localAverage(stations: Station[], center: LatLon, radiusKm = 8): number | null {
  const near = stations.filter((s) => haversineKm(center, s) <= radiusKm);
  if (near.length === 0) return null;
  return near.reduce((acc, s) => acc + s.price, 0) / near.length;
}

/**
 * Declutxera marcadors: prioritza les barates i descarta estacions massa
 * enganxades a una de ja visible (evita píndoles solapades al mapa).
 */
export function declutter(stations: StationWithDist[], minSepKm = 0.45, limit = 60): StationWithDist[] {
  const sorted = [...stations].sort((a, b) => a.price - b.price || a.distKm - b.distKm);
  const kept: StationWithDist[] = [];
  for (const s of sorted) {
    if (kept.every((k) => haversineKm(k, s) >= minSepKm)) kept.push(s);
    if (kept.length >= limit) break;
  }
  return kept.sort((a, b) => a.distKm - b.distKm);
}

/** Les N més barates dins d'un radi. */
export function cheapestNear(stations: Station[], center: LatLon, radiusKm = 25, limit = 20): StationWithDist[] {
  return withDistance(stations, center)
    .filter((s) => s.distKm <= radiusKm)
    .sort((a, b) => a.price - b.price)
    .slice(0, limit);
}

/**
 * Estacions dins del corredor d'una ruta (per defecte 1,5 km de la polilínia),
 * més barates o iguals que la mitjana del voltant de l'origen.
 */
export function stationsAlongRoute(
  stations: Station[],
  route: SavedRoute,
  homeAvg: number | null,
  corridorKm = 1.5,
): RouteMatch[] {
  if (route.geometry.length < 2) return [];
  const out: RouteMatch[] = [];
  for (const s of stations) {
    const detourKm = distToPolylineKm(s, route.geometry);
    if (detourKm > corridorKm) continue;
    const priceVsHomeAvg = homeAvg === null ? 0 : s.price - homeAvg;
    if (homeAvg !== null && priceVsHomeAvg > 0) continue; // només les que milloren el voltant
    out.push({ routeId: route.id, station: s, detourKm, priceVsHomeAvg });
  }
  return out.sort((a, b) => a.station.price - b.station.price);
}
