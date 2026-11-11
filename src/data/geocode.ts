import type { LatLon } from './types';

// Política Nominatim: cerca manual iniciada per l'usuari (NO autocomplete),
// màx 1 req/s, UA identificable, resultats cachejats. Endpoint configurable
// per poder canviar de proveïdor sense actualitzar l'app.
export let NOMINATIM_URL = 'https://nominatim.openstreetmap.org/search';
export function setNominatimUrl(u: string) { NOMINATIM_URL = u; }

const UA = 'BenzineraApp/0.1 (app privada, contacte via GitHub)';
const cache = new Map<string, GeocodeResult[]>();
let lastCall = 0;

export interface GeocodeResult extends LatLon {
  label: string;
}

export async function searchPlace(query: string): Promise<GeocodeResult[]> {
  const q = query.trim();
  if (q.length < 3) return [];
  const hit = cache.get(q.toLowerCase());
  if (hit) return hit;
  const wait = Math.max(0, 1100 - (Date.now() - lastCall));
  if (wait) await new Promise((r) => setTimeout(r, wait));
  lastCall = Date.now();
  const url = `${NOMINATIM_URL}?q=${encodeURIComponent(q)}&format=json&limit=5&countrycodes=es&accept-language=ca`;
  const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' } });
  if (!res.ok) throw new Error(`Geocodificació HTTP ${res.status}`);
  const json = (await res.json()) as { lat: string; lon: string; display_name: string }[];
  const out = json.map((r) => ({ lat: Number(r.lat), lon: Number(r.lon), label: r.display_name }));
  cache.set(q.toLowerCase(), out);
  return out;
}
