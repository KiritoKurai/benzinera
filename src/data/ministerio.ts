import type { FuelProduct, Station } from './types';

const BASE = 'https://sedeaplicaciones.minetur.gob.es/ServiciosRESTCarburantes/PreciosCarburantes';
const UA = 'BenzineraApp/0.1 (contacte: usuari privat)';

export interface StationDataset {
  stations: Station[];
  datasetTime: string; // "Fecha" del dataset, p.ex. "11/11/2026 17:22:58"
  fetchedAt: number;
}

function parsePrice(v: unknown): number | null {
  if (typeof v !== 'string' || v.trim() === '') return null;
  const n = Number(v.replace(',', '.'));
  return Number.isFinite(n) && n > 0 ? n : null;
}

function parseCoord(v: unknown): number | null {
  if (typeof v !== 'string' || v.trim() === '') return null;
  const n = Number(v.replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}

export function parseStations(raw: unknown, fuel: FuelProduct): StationDataset {
  const obj = raw as { Fecha?: string; ListaEESSPrecio?: Record<string, unknown>[] };
  const list = obj?.ListaEESSPrecio ?? [];
  const stations: Station[] = [];
  for (const s of list) {
    // Els endpoints filtrats per producte retornen "PrecioProducto";
    // el dump complet retorna el camp per combustible (p.ex. "Precio Gasolina 95 E5").
    const price = parsePrice(s[fuel.priceField]) ?? parsePrice(s['PrecioProducto']);
    const lat = parseCoord(s['Latitud']);
    const lon = parseCoord(s['Longitud (WGS84)']);
    if (price === null || lat === null || lon === null) continue; // estacions sense preu per aquest combustible queden fora
    // Coordenades invàlides (0,0) o fora d'Espanya: fora (hi ha registres defectuosos al registre oficial)
    if (lat < 27 || lat > 44 || lon < -19 || lon > 5) continue;
    stations.push({
      id: String(s['IDEESS'] ?? ''),
      rotulo: String(s['Rótulo'] ?? '').trim(),
      address: String(s['Dirección'] ?? '').trim(),
      municipio: String(s['Municipio'] ?? '').trim(),
      provincia: String(s['Provincia'] ?? '').trim(),
      lat, lon,
      horario: String(s['Horario'] ?? '').trim(),
      price,
    });
  }
  return { stations, datasetTime: String(obj?.Fecha ?? ''), fetchedAt: Date.now() };
}

async function fetchJson(url: string): Promise<unknown> {
  const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' } });
  if (!res.ok) throw new Error(`Ministeri HTTP ${res.status}: ${url}`);
  return res.json();
}

/** Estacions d'una província amb preu per al combustible (filtre al servidor). */
export async function fetchProvinceStations(provinceCod: string, fuel: FuelProduct): Promise<StationDataset> {
  const raw = await fetchJson(`${BASE}/EstacionesTerrestres/FiltroProvinciaProducto/${provinceCod}/${fuel.id}`);
  return parseStations(raw, fuel);
}

export interface ProductInfo { IDProducto: string; NombreProducto: string; NombreProductoAbreviatura: string }

export async function fetchAllProducts(): Promise<ProductInfo[]> {
  return (await fetchJson(`${BASE}/Listados/ProductosPetroliferos/`)) as ProductInfo[];
}
