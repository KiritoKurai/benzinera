import AsyncStorage from '@react-native-async-storage/async-storage';
import { fetchMunicipioDay, type OfficialPoint } from './ministerio';
import { bestDayToFill, type BestDay } from './bestDay';
import type { FuelProduct } from './types';

/**
 * «Millor dia per omplir» a la zona: mitjana oficial de TOT el municipi cada dia de les últimes
 * 4 setmanes (preu vigent a les 23:59, històric del Ministeri) i el mateix càlcul que la fitxa
 * (sense tendència i amb mostra mínima). Més fiable que una sola estació amb 14 dies.
 * Els dies baixats es desen al mòbil: només la primera vegada fa ~28 peticions.
 */
const KEY = 'benzinera:zoneBestDay:v1';
const DAYS = 28;

export async function loadZoneBestDay(
  idMunicipio: string,
  fuel: FuelProduct,
  onProgress?: (done: number, total: number) => void,
): Promise<{ result: BestDay | null; days: number } | null> {
  if (!idMunicipio) return null;
  let cache: Record<string, number | null> = {};
  try {
    cache = JSON.parse((await AsyncStorage.getItem(KEY)) ?? '{}');
  } catch {}
  const now = new Date();
  const list: { key: string; api: string; day: string; label: string }[] = [];
  for (let i = DAYS; i >= 1; i--) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
    const dd = String(d.getDate()).padStart(2, '0');
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const yyyy = d.getFullYear();
    list.push({ key: `${idMunicipio}|${fuel.id}|${dd}/${mm}/${yyyy}`, api: `${dd}-${mm}-${yyyy}`, day: `${dd}/${mm}/${yyyy}`, label: `${dd}/${mm}` });
  }
  const missing = list.filter((x) => !(x.key in cache));
  let done = list.length - missing.length;
  onProgress?.(done, list.length);
  let errors = 0;
  for (let i = 0; i < missing.length; i += 4) {
    await Promise.all(
      missing.slice(i, i + 4).map(async (x) => {
        try {
          const prices = await fetchMunicipioDay(x.api, idMunicipio, fuel);
          cache[x.key] = prices.length ? prices.reduce((a, b) => a + b, 0) / prices.length : null;
        } catch {
          errors++; // error de xarxa: no es desa, es tornarà a provar
        }
        done++;
        onProgress?.(done, list.length);
      }),
    );
  }
  const entries = Object.entries(cache);
  await AsyncStorage.setItem(KEY, JSON.stringify(Object.fromEntries(entries.slice(-500)))).catch(() => {});
  const pts: OfficialPoint[] = list
    .filter((x) => typeof cache[x.key] === 'number')
    .map((x) => ({ day: x.day, label: x.label, price: cache[x.key] as number }));
  if (pts.length === 0 && errors) return null;
  return { result: bestDayToFill(pts), days: pts.length };
}
