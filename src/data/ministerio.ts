import type { FuelProduct, Station } from './types';

// El Ministeri va moure l'API a energia.serviciosmin.gob.es (mateixes rutes i mateix JSON);
// l'host antic sedeaplicaciones.minetur.gob.es ara retorna 503. Provem el nou i, si falla, l'antic.
const BASES = [
  'https://energia.serviciosmin.gob.es/ServiciosRESTCarburantes/PreciosCarburantes',
  'https://sedeaplicaciones.minetur.gob.es/ServiciosRESTCarburantes/PreciosCarburantes',
];
const BASE = BASES[0];
const TIMEOUT_MS = 20000;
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
    const lon = parseCoord(s['Longitud (WGS84)'] ?? s['Longitud_x0020__x0028_WGS84_x0029_']);
    if (price === null || lat === null || lon === null) continue; // estacions sense preu per aquest combustible queden fora
    // Coordenades invàlides (0,0) o fora d'Espanya: fora (hi ha registres defectuosos al registre oficial)
    if (lat < 27 || lat > 44 || lon < -19 || lon > 5) continue;
    stations.push({
      id: String(s['IDEESS'] ?? ''),
      rotulo: String(s['Rótulo'] ?? '').trim(),
      address: String(s['Dirección'] ?? '').trim(),
      municipio: String(s['Municipio'] ?? '').trim(),
      provincia: String(s['Provincia'] ?? '').trim(),
      idMunicipio: String(s['IDMunicipio'] ?? '').trim(),
      lat, lon,
      horario: String(s['Horario'] ?? '').trim(),
      price,
      ...(String(s['Tipo Venta'] ?? '').trim().toUpperCase() === 'R' ? { restricted: true } : {}),
    });
  }
  return { stations, datasetTime: String(obj?.Fecha ?? ''), fetchedAt: Date.now() };
}

let preferred = 0; // host que ha funcionat l'última vegada

async function fetchOnce(url: string): Promise<unknown> {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), TIMEOUT_MS); // sense límit, una connexió penjada deixava l'app esperant
  try {
    const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' }, signal: ctl.signal });
    if (!res.ok) throw new Error(`Ministeri HTTP ${res.status}: ${url}`);
    return await res.json();
  } finally {
    clearTimeout(t);
  }
}

/** `url` es construeix amb BASE; si el host falla, es reintenta amb l'altre. */
async function fetchJson(url: string): Promise<unknown> {
  const path = url.startsWith(BASE) ? url.slice(BASE.length) : null;
  if (path === null) return fetchOnce(url);
  const order = [preferred, ...BASES.map((_, i) => i).filter((i) => i !== preferred)];
  let lastErr: unknown;
  for (const i of order) {
    try {
      const data = await fetchOnce(BASES[i] + path);
      preferred = i;
      return data;
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr;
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

// ---- Històric oficial diari (preu vigent a les 23:59 de cada dia, font: Ministeri) ----

import AsyncStorage from '@react-native-async-storage/async-storage';

export interface OfficialPoint { label: string; day: string; price: number } // label "dd/mm", day "dd/mm/yyyy"

const HIST_KEY = 'benzinera:histOficial:v2';
let histCache: Record<string, number | null> | null = null;

async function loadHist(): Promise<Record<string, number | null>> {
  if (histCache) return histCache;
  try {
    const raw = await AsyncStorage.getItem(HIST_KEY);
    histCache = raw ? JSON.parse(raw) : {};
  } catch {
    histCache = {};
  }
  if (Object.keys(histCache!).length > 6000) histCache = {}; // sostre: es torna a omplir sol
  return histCache!;
}

function saveHist(): void {
  if (histCache) AsyncStorage.setItem(HIST_KEY, JSON.stringify(histCache)).catch(() => {});
}

/**
 * Sèrie oficial diària d'una estació per a un combustible (últims `days` dies TANCATS; avui no compta).
 * null si no es pot obtenir res (xarxa); llista possiblement curta si l'estació no va reportar algun dia.
 */
// 'legacy' = dataset desat d'abans d'existir idMunicipio: els preus segueixen sent vàlids,
// però l'històric oficial no es pot demanar fins a la propera baixada fresca.
export async function fetchOfficialHistory(station: Station, fuel: FuelProduct, days = 14): Promise<OfficialPoint[] | null | 'legacy'> {
  if (!station.idMunicipio) return 'legacy';
  const cache = await loadHist();
  const now = new Date();
  const dayList: { day: string; label: string; url: string; key: string }[] = [];
  for (let i = days; i >= 1; i--) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
    const dd = String(d.getDate()).padStart(2, '0');
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const yyyy = d.getFullYear();
    dayList.push({
      day: `${dd}/${mm}/${yyyy}`,
      label: `${dd}/${mm}`,
      // La clau inclou station.id: dues estacions del MATEIX municipi tenen sèries diferents.
      key: `${station.id}|${station.idMunicipio}|${fuel.id}|${dd}/${mm}/${yyyy}`,
      url: `${BASE}/EstacionesTerrestresHist/FiltroMunicipioProducto/${dd}-${mm}-${yyyy}/${station.idMunicipio}/${fuel.id}`,
    });
  }
  let anyError = false;
  const missing = dayList.filter((d) => !(d.key in cache));
  for (let i = 0; i < missing.length; i += 3) {
    await Promise.all(
      missing.slice(i, i + 3).map(async (d) => {
        try {
          const raw = await fetchJson(d.url);
          const list = (raw as { ListaEESSPrecio?: Record<string, unknown>[] })?.ListaEESSPrecio ?? [];
          const row = list.find((s) => String(s['IDEESS']) === station.id);
          // null cachejat = l'estació no va reportar preu aquell dia (dada, no error)
          cache[d.key] = row ? parsePrice(row[fuel.priceField]) ?? parsePrice(row['PrecioProducto']) : null;
        } catch {
          anyError = true; // error de xarxa: no es cacheja, es reintentarà
        }
      }),
    );
  }
  saveHist();
  const out: OfficialPoint[] = [];
  for (const d of dayList) {
    const p = cache[d.key];
    if (p != null) out.push({ label: d.label, day: d.day, price: p });
  }
  if (out.length === 0 && anyError) return null;
  return out;
}

/** Preus d'un dia passat (dd-mm-yyyy) per municipi i producte (per al «millor dia per omplir»). */
export async function fetchMunicipioDay(ddmmyyyy: string, idMunicipio: string, fuel: FuelProduct): Promise<number[]> {
  const raw = await fetchJson(`${BASE}/EstacionesTerrestresHist/FiltroMunicipioProducto/${ddmmyyyy}/${idMunicipio}/${fuel.id}`);
  const list = (raw as { ListaEESSPrecio?: Record<string, unknown>[] })?.ListaEESSPrecio ?? [];
  const out: number[] = [];
  for (const r of list) {
    const p = parsePrice(r[fuel.priceField]) ?? parsePrice(r['PrecioProducto']);
    if (p !== null) out.push(p);
  }
  return out;
}
