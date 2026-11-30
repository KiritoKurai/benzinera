import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY = 'benzinera:history:v1';
const MAX_POINTS = 40000; // sostre de seguretat

export interface PricePoint {
  ts: number; // epoch ms
  stationId: string;
  fuelId: string;
  price: number;
}

type HistoryMap = Record<string, PricePoint[]>; // clau `${stationId}:${fuelId}`

let cache: HistoryMap | null = null;

async function load(): Promise<HistoryMap> {
  if (cache) return cache;
  try {
    const raw = await AsyncStorage.getItem(KEY);
    cache = raw ? (JSON.parse(raw) as HistoryMap) : {};
  } catch {
    cache = {};
  }
  return cache!;
}

/** Desa una instantània de preus (una entrada per estació i combustible). */
export async function recordSnapshot(stations: { id: string; price: number }[], fuelId: string, ts = Date.now()): Promise<void> {
  const h = await load();
  for (const s of stations) {
    const k = `${s.id}:${fuelId}`;
    const arr = (h[k] ??= []);
    const last = arr[arr.length - 1];
    // Evita duplicats si el preu no ha canviat en menys de 6 h
    if (last && last.price === s.price && ts - last.ts < 6 * 3600 * 1000) continue;
    arr.push({ ts, stationId: s.id, fuelId, price: s.price });
  }
  // cap global: si superem el sostre, retallem les sèries més llargues
  let total = Object.values(h).reduce((a, v) => a + v.length, 0);
  if (total > MAX_POINTS) {
    for (const k of Object.keys(h)) {
      if (h[k].length > 200) h[k] = h[k].slice(-200);
    }
  }
  await AsyncStorage.setItem(KEY, JSON.stringify(h)).catch(() => {});
}

export interface StationStats {
  points: number;
  since: number; // ts del primer punt
  min: number;
  max: number;
  avg: number;
  last: number;
  trend7d: number | null; // diferència últim - primer dels últims 7 dies (negatiu = baixa)
}

export async function statsFor(stationId: string, fuelId: string): Promise<StationStats | null> {
  const h = await load();
  const arr = h[`${stationId}:${fuelId}`];
  if (!arr || arr.length === 0) return null;
  const prices = arr.map((p) => p.price);
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  const avg = prices.reduce((a, b) => a + b, 0) / prices.length;
  const weekAgo = Date.now() - 7 * 24 * 3600 * 1000;
  const recent = arr.filter((p) => p.ts >= weekAgo);
  const trend7d = recent.length >= 2 ? recent[recent.length - 1].price - recent[0].price : null;
  return { points: arr.length, since: arr[0].ts, min, max, avg, last: prices[prices.length - 1], trend7d };
}

export async function historySince(): Promise<number | null> {
  const h = await load();
  let min: number | null = null;
  for (const arr of Object.values(h)) {
    if (arr.length && (min === null || arr[0].ts < min)) min = arr[0].ts;
  }
  return min;
}
