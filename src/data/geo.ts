import type { LatLon } from './types';

const R = 6371;

export function haversineKm(a: LatLon, b: LatLon): number {
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLon = ((b.lon - a.lon) * Math.PI) / 180;
  const la1 = (a.lat * Math.PI) / 180;
  const la2 = (b.lat * Math.PI) / 180;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(la1) * Math.cos(la2) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** Ray-casting point-in-polygon sobre un anell [lon,lat][] */
export function pointInRing(lon: number, lat: number, ring: number[][]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0], yi = ring[i][1];
    const xj = ring[j][0], yj = ring[j][1];
    if (yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

export interface ProvinceShape {
  cod: string;
  name: string;
  bbox: [number, number, number, number];
  rings: number[][][];
}

export interface ProvinceInfoLite {
  cod: string;
  name: string;
}

export function provinceAt(shapes: ProvinceShape[], lat: number, lon: number): ProvinceInfoLite | null {
  for (const s of shapes) {
    const [x0, y0, x1, y1] = s.bbox;
    if (lon < x0 || lon > x1 || lat < y0 || lat > y1) continue;
    for (const ring of s.rings) {
      if (pointInRing(lon, lat, ring)) return { cod: s.cod, name: s.name };
    }
  }
  return null;
}

/** Distància mínima (km) d'un punt a una polilínia (aprox equirectangular). */
export function distToPolylineKm(p: LatLon, line: LatLon[]): number {
  if (line.length === 0) return Infinity;
  let min = Infinity;
  const kx = 111.32 * Math.cos((p.lat * Math.PI) / 180);
  const ky = 110.57;
  const px = p.lon * kx, py = p.lat * ky;
  for (let i = 0; i < line.length - 1; i++) {
    const ax = line[i].lon * kx, ay = line[i].lat * ky;
    const bx = line[i + 1].lon * kx, by = line[i + 1].lat * ky;
    const dx = bx - ax, dy = by - ay;
    const len2 = dx * dx + dy * dy;
    let t = len2 === 0 ? 0 : ((px - ax) * dx + (py - ay) * dy) / len2;
    t = Math.max(0, Math.min(1, t));
    const cx = ax + t * dx, cy = ay + t * dy;
    const d = Math.hypot(px - cx, py - cy);
    if (d < min) min = d;
  }
  return min;
}

/** Distància aproximada (km) d'un punt al contorn d'una província (per decidir veïnes). */
export function distToProvinceKm(p: LatLon, s: ProvinceShape): number {
  const [x0, y0, x1, y1] = s.bbox;
  if (p.lon < x0 - 1 || p.lon > x1 + 1 || p.lat < y0 - 1 || p.lat > y1 + 1) return Infinity;
  let min = Infinity;
  for (const ring of s.rings) {
    const line = ring.map(([lon, lat]) => ({ lat, lon }));
    const d = distToPolylineKm(p, line);
    if (d < min) min = d;
  }
  return min;
}
