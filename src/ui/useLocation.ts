import { useCallback, useEffect, useMemo, useState } from 'react';
import { Platform } from 'react-native';
import type { LatLon } from '../data/types';

export type LocState =
  | { status: 'pending' }
  | { status: 'denied' }
  | { status: 'ok'; loc: LatLon; approximate?: boolean }
  | { status: 'error' };

type ExpoLoc = typeof import('expo-location');

// Límits perquè una posició recordada MAI es faci passar per actual:
const LAST_KNOWN_MAX_AGE_MS = 5 * 60 * 1000; // mapa inicial: com a molt 5 min
const LAST_KNOWN_MAX_ACC_M = 1000;           // i amb precisió raonable
const RECENTER_MAX_AGE_MS = 60 * 1000;       // recentrar: només si és de l'últim minut
const RECENTER_MAX_ACC_M = 100;              // i precisa

type Fix = { loc: LatLon; ageMs: number; accuracy: number | null };

function toFix(pos: { coords: { latitude: number; longitude: number; accuracy: number | null }; timestamp: number }): Fix {
  return {
    loc: { lat: pos.coords.latitude, lon: pos.coords.longitude },
    ageMs: Math.max(0, Date.now() - pos.timestamp),
    accuracy: pos.coords.accuracy ?? null,
  };
}

/** getCurrentPositionAsync amb timeout propi: si el GPS triga massa, no ens quedem penjats. */
async function currentWithTimeout(
  Location: ExpoLoc,
  accuracy: number,
  ms: number,
): Promise<LatLon | null> {
  try {
    const pos = await Promise.race([
      Location.getCurrentPositionAsync({ accuracy: accuracy as any }),
      new Promise<null>((res) => setTimeout(() => res(null), ms)),
    ]);
    if (!pos) return null;
    return { lat: pos.coords.latitude, lon: pos.coords.longitude };
  } catch {
    return null;
  }
}

/** Última posició coneguda, NOMÉS si és prou recent i precisa per a l'ús demanat. */
async function lastKnown(Location: ExpoLoc, maxAgeMs: number, maxAccM: number): Promise<Fix | null> {
  try {
    const pos = await Location.getLastKnownPositionAsync({ maxAge: maxAgeMs, requiredAccuracy: maxAccM });
    if (!pos) return null;
    const fix = toFix(pos);
    if (fix.ageMs > maxAgeMs) return null;
    if (fix.accuracy !== null && fix.accuracy > maxAccM) return null;
    return fix;
  } catch {
    return null;
  }
}

let seq = 0; // token monotònic: una resposta tardana mai no pisa un fix més nou

export function useDeviceLocation(): LocState & { retry: () => void } {
  const [state, setState] = useState<LocState>({ status: 'pending' });
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => setAttempt((a) => a + 1), []);
  useEffect(() => {
    let cancelled = false;
    const my = ++seq;
    setState((cur) => (cur.status === 'ok' ? cur : { status: 'pending' }));
    (async () => {
      try {
        if (Platform.OS === 'web') {
          const pos = await new Promise<GeolocationPosition>((res, rej) =>
            navigator.geolocation.getCurrentPosition(res, rej, { timeout: 10000 }),
          );
          if (!cancelled && my === seq) setState({ status: 'ok', loc: { lat: pos.coords.latitude, lon: pos.coords.longitude } });
          return;
        }
        const Location = await import('expo-location');
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status !== 'granted') {
          if (!cancelled && my === seq) setState({ status: 'denied' });
          return;
        }
        // 1) última posició coneguda, MARCADA com a aproximada (mai es fa passar per actual)
        const known = await lastKnown(Location, LAST_KNOWN_MAX_AGE_MS, LAST_KNOWN_MAX_ACC_M);
        if (known && !cancelled && my === seq) setState({ status: 'ok', loc: known.loc, approximate: true });
        // 2) fix precís amb timeout; si falla, un reintent a precisió balancejada
        const fresh =
          (await currentWithTimeout(Location, Location.Accuracy.High, 10000)) ??
          (await currentWithTimeout(Location, Location.Accuracy.Balanced, 10000));
        if (cancelled || my !== seq) return;
        if (fresh) {
          setState({ status: 'ok', loc: fresh });
        } else if (!known) {
          setState({ status: 'error' });
        }
      } catch {
        if (!cancelled && my === seq) setState({ status: 'error' });
      }
    })();
    return () => { cancelled = true; };
  }, [attempt]);
  return useMemo(() => ({ ...state, retry }), [state, retry]);
}

/** Posició fresca del dispositiu (per al botó de recentrar). null si no es pot; MAI una posició vella. */
export interface DeviceFix {
  loc: LatLon;
  heading: number | null; // graus (0 = nord) si et mous; null si estàs aturat o no se sap
  speed: number | null; // m/s
}

/** Posició amb rumb i velocitat (per a «Necessito benzina ja»: prioritza les que tens al davant). */
export async function getDeviceFix(): Promise<DeviceFix | null> {
  try {
    if (Platform.OS === 'web') {
      const pos = await new Promise<GeolocationPosition>((res, rej) => navigator.geolocation.getCurrentPosition(res, rej, { timeout: 8000 }));
      return { loc: { lat: pos.coords.latitude, lon: pos.coords.longitude }, heading: pos.coords.heading ?? null, speed: pos.coords.speed ?? null };
    }
    const Location = await import('expo-location');
    const { status } = await Location.getForegroundPermissionsAsync();
    if (status !== 'granted') return null;
    const pos = await Promise.race([
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }),
      new Promise<null>((res) => setTimeout(() => res(null), 8000)),
    ]);
    if (!pos) return null;
    const h = pos.coords.heading;
    const v = pos.coords.speed;
    return {
      loc: { lat: pos.coords.latitude, lon: pos.coords.longitude },
      heading: typeof h === 'number' && h >= 0 ? h : null,
      speed: typeof v === 'number' && v >= 0 ? v : null,
    };
  } catch {
    return null;
  }
}

export async function getDevicePosition(): Promise<LatLon | null> {
  try {
    if (Platform.OS === 'web') {
      const pos = await new Promise<GeolocationPosition>((res, rej) =>
        navigator.geolocation.getCurrentPosition(res, rej, { timeout: 8000 }),
      );
      return { lat: pos.coords.latitude, lon: pos.coords.longitude };
    }
    const Location = await import('expo-location');
    const { status } = await Location.getForegroundPermissionsAsync();
    if (status !== 'granted') return null;
    const fresh = await currentWithTimeout(Location, Location.Accuracy.High, 8000);
    if (fresh) return fresh;
    // fallback molt estricte: només un fix de l'últim minut i precís; altrament null (no saltem a llocs vells)
    const known = await lastKnown(Location, RECENTER_MAX_AGE_MS, RECENTER_MAX_ACC_M);
    return known ? known.loc : null;
  } catch {
    return null;
  }
}
