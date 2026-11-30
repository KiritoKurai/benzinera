import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { COMMON_FUELS } from './fuelCatalog';
import { fetchProvinceStations } from './ministerio';
import type { Station } from './types';

export const ALERT_TASK = 'pumpdown-price-alerts';
const STATE_KEY = 'benzinera:alertPrices:v1'; // últim preu vist per `${fuelId}:${stationId}`
const PERSIST_KEY = 'benzinera:v2';
import { findDrops, dropMessage, MIN_DROP_EUR, type Drop } from './alertsCore';
export { findDrops, dropMessage, MIN_DROP_EUR };
export type { Drop };

async function readPersisted(): Promise<{ favorites: string[]; fuelId: string; provinces: string[] } | null> {
  const raw = await AsyncStorage.getItem(PERSIST_KEY);
  if (!raw) return null;
  const p = JSON.parse(raw) as { favorites?: string[]; settings?: { fuelId?: string }; datasets?: Record<string, { stations: Station[] }> };
  const favorites = p.favorites ?? [];
  const fuelId = p.settings?.fuelId ?? '1';
  if (!favorites.length) return null;
  const fav = new Set(favorites);
  // províncies (codi) on viu alguna favorita, segons els datasets desats per al combustible actiu
  const provinces = Object.entries(p.datasets ?? {})
    .filter(([k, d]) => k.endsWith(`:${fuelId}`) && d.stations.some((s) => fav.has(s.id)))
    .map(([k]) => k.split(':')[0]);
  return { favorites, fuelId, provinces };
}

/** Comprova les favorites, torna les baixades i desa els preus vistos. Cap xarxa si no hi ha favorites. */
export async function checkFavoriteDrops(): Promise<Drop[]> {
  const info = await readPersisted();
  if (!info || !info.provinces.length) return [];
  const fuel = COMMON_FUELS.find((f) => f.id === info.fuelId);
  if (!fuel) return [];
  const raw = await AsyncStorage.getItem(STATE_KEY);
  let prev: Record<string, number> = raw ? JSON.parse(raw) : {};
  const all: Drop[] = [];
  for (const prov of info.provinces) {
    const ds = await fetchProvinceStations(prov, fuel);
    const r = findDrops(prev, ds.stations, info.favorites, fuel.id, fuel.name);
    all.push(...r.drops);
    prev = r.next;
  }
  await AsyncStorage.setItem(STATE_KEY, JSON.stringify(prev));
  return all;
}

// ---- Part nativa (Android): notificació local + tasca en segon pla (Android decideix quan; mínim ~15 min) ----

async function notify(drops: Drop[]) {
  const N = require('expo-notifications') as typeof import('expo-notifications');
  for (const d of drops.slice(0, 3)) {
    const m = dropMessage(d);
    await N.scheduleNotificationAsync({ content: { title: m.title, body: m.body }, trigger: null });
  }
}

export async function runAlertCheck(): Promise<void> {
  if (Platform.OS === 'web') return;
  const drops = await checkFavoriteDrops();
  if (drops.length) await notify(drops);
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
