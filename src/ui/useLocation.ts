import { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import type { LatLon } from '../data/types';

export type LocState =
  | { status: 'pending' }
  | { status: 'denied' }
  | { status: 'ok'; loc: LatLon }
  | { status: 'error' };

export function useDeviceLocation(): LocState {
  const [state, setState] = useState<LocState>({ status: 'pending' });
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        if (Platform.OS === 'web') {
          const pos = await new Promise<GeolocationPosition>((res, rej) =>
            navigator.geolocation.getCurrentPosition(res, rej, { timeout: 10000 }),
          );
          if (!cancelled) setState({ status: 'ok', loc: { lat: pos.coords.latitude, lon: pos.coords.longitude } });
          return;
        }
        const Location = await import('expo-location');
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status !== 'granted') {
          if (!cancelled) setState({ status: 'denied' });
          return;
        }
        const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
        if (!cancelled) setState({ status: 'ok', loc: { lat: pos.coords.latitude, lon: pos.coords.longitude } });
      } catch {
        if (!cancelled) setState({ status: 'error' });
      }
    })();
    return () => { cancelled = true; };
  }, []);
  return state;
}
