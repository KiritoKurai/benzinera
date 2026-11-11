import type { LatLon } from './types';

// Servidor demo d'OSRM: best-effort, UA propi, atribució ODbL+OSRM.
// Només s'hi consulta quan l'usuari afegeix o actualitza una ruta.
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
