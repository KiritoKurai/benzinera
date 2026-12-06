import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { COMMON_FUELS } from './fuelCatalog';
import { fetchProvinceStations } from './ministerio';
import type { Station } from './types';

export const ALERT_TASK = 'pumpdown-price-alerts';
const STATE_KEY = 'benzinera:alertPrices:v1'; // últim preu vist per `${fuelId}:${stationId}`
const PERSIST_KEY = 'benzinera:v2';
import { findDrops, dropMessage, MIN_DROP_EUR, findThresholdHits, thresholdMessage, goodDayCheck, type Drop, type ThresholdHit } from './alertsCore';
const GOODDAY_KEY = 'benzinera:alertGoodDay:v1'; // { hist: {yyyy-mm-dd: mitjana}, notified: 'yyyy-mm-dd' }
export { findDrops, dropMessage, MIN_DROP_EUR };
export type { Drop };

async function readPersisted(): Promise<{ favorites: string[]; fuelId: string; provinces: string[]; threshold?: number; goodDay: boolean } | null> {
  const raw = await AsyncStorage.getItem(PERSIST_KEY);
  if (!raw) return null;
  const p = JSON.parse(raw) as {
    favorites?: string[];
    settings?: { fuelId?: string; alertThreshold?: number; alertGoodDay?: boolean };
    datasets?: Record<string, { stations: Station[] }>;
  };
  const favorites = p.favorites ?? [];
  const fuelId = p.settings?.fuelId ?? '1';
  if (!favorites.length) return null;
  const fav = new Set(favorites);
  // províncies (codi) on viu alguna favorita, segons els datasets desats per al combustible actiu
  const provinces = Object.entries(p.datasets ?? {})
    .filter(([k, d]) => k.endsWith(`:${fuelId}`) && d.stations.some((s) => fav.has(s.id)))
    .map(([k]) => k.split(':')[0]);
  return { favorites, fuelId, provinces, threshold: p.settings?.alertThreshold, goodDay: p.settings?.alertGoodDay !== false };
}

export interface AlertResult {
  drops: Drop[];
  hits: ThresholdHit[];
  goodDay: { diffCts: number; avg: number; fuelName: string } | null;
}

/** Comprova les favorites: baixades, llindar i «bon dia per omplir». Cap xarxa si no hi ha favorites. */
export async function checkFavoriteAlerts(): Promise<AlertResult> {
  const empty: AlertResult = { drops: [], hits: [], goodDay: null };
  const info = await readPersisted();
  if (!info || !info.provinces.length) return empty;
  const fuel = COMMON_FUELS.find((f) => f.id === info.fuelId);
  if (!fuel) return empty;
  const raw = await AsyncStorage.getItem(STATE_KEY);
  let prev: Record<string, number> = raw ? JSON.parse(raw) : {};
  const drops: Drop[] = [];
  const hits: ThresholdHit[] = [];
  const favPrices: number[] = [];
  const fav = new Set(info.favorites);
  for (const prov of info.provinces) {
    const ds = await fetchProvinceStations(prov, fuel);
    hits.push(...findThresholdHits(prev, ds.stations, info.favorites, fuel.id, fuel.name, info.threshold));
    const r = findDrops(prev, ds.stations, info.favorites, fuel.id, fuel.name);
    drops.push(...r.drops);
    prev = r.next;
    for (const s of ds.stations) if (fav.has(s.id)) favPrices.push(s.price);
  }
  await AsyncStorage.setItem(STATE_KEY, JSON.stringify(prev));

  let goodDay: AlertResult['goodDay'] = null;
  if (info.goodDay && favPrices.length) {
    const d = new Date();
    const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const avg = favPrices.reduce((a, b) => a + b, 0) / favPrices.length;
    const st = JSON.parse((await AsyncStorage.getItem(GOODDAY_KEY)) ?? '{}') as { hist?: Record<string, number>; notified?: string };
    // la mitjana del dia és la mínima vista aquell dia (els preus van canviant)
    const hist = { ...(st.hist ?? {}) };
    const todayAvg = Math.min(avg, hist[today] ?? Infinity);
    const r = goodDayCheck(hist, today, todayAvg);
    let notified = st.notified;
    if (r.diff !== null && st.notified !== today) {
      goodDay = { diffCts: r.diff * 100, avg: todayAvg, fuelName: fuel.name };
      notified = today;
    }
    await AsyncStorage.setItem(GOODDAY_KEY, JSON.stringify({ hist: r.next, notified }));
  }
  return { drops, hits, goodDay };
}

/** Compatibilitat: només les baixades. */
export async function checkFavoriteDrops(): Promise<Drop[]> {
  return (await checkFavoriteAlerts()).drops;
}

// ---- Part nativa (Android): notificació local + tasca en segon pla (Android decideix quan; mínim ~15 min) ----

async function notify(r: AlertResult) {
  const N = require('expo-notifications') as typeof import('expo-notifications');
  const msgs: { title: string; body: string }[] = [];
  // el llindar mana: si una favorita creua el teu límit, aquest és l'avís (no també el de «ha baixat»)
  const hitIds = new Set(r.hits.map((h) => h.id));
  for (const h of r.hits) msgs.push(thresholdMessage(h));
  for (const d of r.drops) if (!hitIds.has(d.id)) msgs.push(dropMessage(d));
  if (r.goodDay) {
    msgs.push({
      title: 'Avui és bon dia per omplir',
      body: `Les teves favorites estan ${r.goodDay.diffCts.toFixed(1).replace('.', ',')} c/l per sota de la mitjana de la setmana (${r.goodDay.fuelName}).`,
    });
  }
  for (const m of msgs.slice(0, 3)) {
    await N.scheduleNotificationAsync({ content: { title: m.title, body: m.body }, trigger: null });
  }
}

export async function runAlertCheck(): Promise<void> {
  if (Platform.OS === 'web') return;
  const r = await checkFavoriteAlerts();
  if (r.drops.length || r.hits.length || r.goodDay) await notify(r);
}

/** Definició de la tasca: s'ha de cridar a l'arrencada (index.ts), fora de qualsevol component. */
export function defineAlertTask() {
  if (Platform.OS === 'web') return;
  const TM = require('expo-task-manager') as typeof import('expo-task-manager');
  const BT = require('expo-background-task') as typeof import('expo-background-task');
  TM.defineTask(ALERT_TASK, async () => {
    try {
      await runAlertCheck();
      return BT.BackgroundTaskResult.Success;
    } catch {
      return BT.BackgroundTaskResult.Failed;
    }
  });
}

/** Activa les alertes: demana permís de notificacions i registra la tasca. Retorna un text d'error o null. */
export async function enableAlerts(): Promise<string | null> {
  if (Platform.OS === 'web') return 'Les alertes només funcionen a l\'app del mòbil.';
  try {
    const N = require('expo-notifications') as typeof import('expo-notifications');
    const BT = require('expo-background-task') as typeof import('expo-background-task');
    if (Platform.OS === 'android') {
      await N.setNotificationChannelAsync('preus', { name: 'Baixades de preu', importance: N.AndroidImportance.DEFAULT });
    }
    let st = await N.getPermissionsAsync();
    if (!st.granted) st = await N.requestPermissionsAsync();
    if (!st.granted) return 'Cal permís de notificacions per rebre les alertes.';
    await BT.registerTaskAsync(ALERT_TASK, { minimumInterval: 60 }); // minuts; Android pot endarrerir-ho
    // Foto inicial dels preus perquè la propera baixada es detecti
    await checkFavoriteDrops().catch(() => []);
    return null;
  } catch (e) {
    return 'No s\'han pogut activar les alertes en aquest dispositiu.';
  }
}

export async function disableAlerts(): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    const BT = require('expo-background-task') as typeof import('expo-background-task');
    await BT.unregisterTaskAsync(ALERT_TASK);
  } catch {}
}
