import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import type { LatLon, Station } from '../data/types';
import { haversineKm } from '../data/geo';
import { openState } from '../data/hours';

/**
 * Resum que llegeix el widget de la pantalla d'inici. El desa l'app quan té preus i el widget
 * el refresca sol cada ~30 min (baixa la província del Ministeri), sense obrir l'app.
 * Preus oficials (sense descomptes personals) perquè el widget no depengui de l'estat de l'app.
 */
export const SNAP_KEY = 'benzinera:widget:v1';

export interface SnapStation {
  id: string;
  name: string;
  municipio: string;
  price: number;
  distKm: number;
  open: boolean;
  lat: number;
  lon: number;
}

export interface WidgetSnapshot {
  fuelId: string;
  fuelShort: string;
  loc: LatLon;
  provinces: string[];
  favorites: string[];
  radiusKm: number;
  cheapest: SnapStation | null;
  favs: SnapStation[]; // fins a 2
  top: SnapStation[]; // les 6 més barates obertes a prop (per a Android Auto)
  avg: number | null;
  updatedAt: number; // quan es van baixar els preus (ms)
}

const toSnap = (s: Station, loc: LatLon): SnapStation => ({
  id: s.id,
  name: s.rotulo,
  municipio: s.municipio,
  price: s.price,
  distKm: haversineKm(loc, s),
  open: openState(s.horario).state !== 'closed',
  lat: s.lat,
  lon: s.lon,
});

/** Calcula el resum a partir d'estacions (ja filtrades per combustible i sense les restringides). */
export function buildSnapshot(args: {
  stations: Station[];
  loc: LatLon;
  fuelId: string;
  fuelShort: string;
  provinces: string[];
  favorites: string[];
  radiusKm?: number;
  updatedAt: number;
}): WidgetSnapshot {
  const radius = Math.min(args.radiusKm ?? 8, 10); // el widget mira a prop (com la targeta «a prop teu»)
  const near = args.stations.map((s) => toSnap(s, args.loc)).filter((s) => s.distKm <= radius);
  const open = near.filter((s) => s.open);
  const pool = open.length ? open : near;
  const cheapest = pool.reduce<SnapStation | null>((b, s) => (!b || s.price < b.price || (s.price === b.price && s.distKm < b.distKm) ? s : b), null);
  const favSet = new Set(args.favorites);
  const favs = args.stations
    .filter((s) => favSet.has(s.id))
    .map((s) => toSnap(s, args.loc))
    .sort((a, b) => a.price - b.price)
    .slice(0, 2);
  const top = [...pool].sort((a, b) => a.price - b.price || a.distKm - b.distKm).slice(0, 6);
  const avg = near.length ? near.reduce((a, s) => a + s.price, 0) / near.length : null;
  return { fuelId: args.fuelId, fuelShort: args.fuelShort, loc: args.loc, provinces: args.provinces, favorites: args.favorites, radiusKm: radius, cheapest, favs, top, avg, updatedAt: args.updatedAt };
}

export async function readSnapshot(): Promise<WidgetSnapshot | null> {
  try {
    const raw = await AsyncStorage.getItem(SNAP_KEY);
    return raw ? (JSON.parse(raw) as WidgetSnapshot) : null;
  } catch {
    return null;
  }
}

let lastSaved = '';
/** Desa el resum i, si ha canviat, demana al widget que es torni a dibuixar. */
export async function saveSnapshot(snap: WidgetSnapshot): Promise<void> {
  const key = JSON.stringify([snap.fuelId, snap.top.map((f) => f.id + f.price), snap.favs.map((f) => f.id + f.price), snap.updatedAt]);
  if (key === lastSaved) return;
  lastSaved = key;
  await AsyncStorage.setItem(SNAP_KEY, JSON.stringify(snap)).catch(() => {});
  if (Platform.OS !== 'android') return;
  try {
    const { requestWidgetUpdate } = await import('react-native-android-widget');
    const { renderPumpWidget } = await import('./PumpWidget');
    await requestWidgetUpdate({ widgetName: 'Preus', renderWidget: (info) => renderPumpWidget(snap, info) });
  } catch {
    // sense widget afegit (o web): res a fer
  }
}
