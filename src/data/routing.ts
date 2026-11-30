import type { LatLon } from './types';

// Servidor demo d'OSRM: best-effort, UA propi, atribució ODbL+OSRM.
// Només s'hi consulta quan l'usuari afegeix/actualitza una ruta o demana el trajecte a una estació.
export let OSRM_URL = 'https://router.project-osrm.org/route/v1/driving';
export function setOsrmUrl(u: string) { OSRM_URL = u; }

const UA = 'BenzineraApp/0.1 (app privada)';

export async function routeGeometry(from: LatLon, to: LatLon): Promise<LatLon[]> {
  const url = `${OSRM_URL}/${from.lon},${from.lat};${to.lon},${to.lat}?overview=full&geometries=geojson`;
  const res = await fetch(url, { headers: { 'User-Agent': UA } });
  if (!res.ok) throw new Error(`Ruta HTTP ${res.status}`);
  const json = (await res.json()) as {
    code: string;
    routes?: { geometry: { coordinates: [number, number][] } }[];
  };
  if (json.code !== 'Ok' || !json.routes?.length) throw new Error(`Ruta no trobada (${json.code})`);
  return json.routes[0].geometry.coordinates.map(([lon, lat]) => ({ lat, lon }));
}

export interface Trip {
  geometry: LatLon[];
  distanceKm: number; // per carretera
  durationMin: number; // estimació OSRM SENSE trànsit en directe
}

/** Trajecte puntual (p. ex. de la posició actual a una estació), amb km i minuts. */
export async function routeTrip(from: LatLon, to: LatLon): Promise<Trip> {
  const url = `${OSRM_URL}/${from.lon},${from.lat};${to.lon},${to.lat}?overview=full&geometries=geojson`;
  const res = await fetch(url, { headers: { 'User-Agent': UA } });
  if (!res.ok) throw new Error(`Ruta HTTP ${res.status}`);
  const json = (await res.json()) as {
    code: string;
    routes?: { geometry: { coordinates: [number, number][] }; distance: number; duration: number }[];
  };
  if (json.code !== 'Ok' || !json.routes?.length) throw new Error(`Ruta no trobada (${json.code})`);
  const rt = json.routes[0];
  return {
    geometry: rt.geometry.coordinates.map(([lon, lat]) => ({ lat, lon })),
    distanceKm: rt.distance / 1000,
    durationMin: rt.duration / 60,
  };
}
