import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { FuelProduct, LatLon, SavedRoute, Station } from '../data/types';
import { COMMON_FUELS } from '../data/fuelCatalog';
import { fetchProvinceStations, type StationDataset } from '../data/ministerio';
import { distToProvinceKm, provinceAt, type ProvinceShape } from '../data/geo';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const PROVINCES = require('../assets/provinces.json') as ProvinceShape[];

const DATASET_TTL_MS = 15 * 60 * 1000; // els preus es van actualitzant al llarg del dia
const NEIGHBOR_KM = 30; // províncies veïnes si som a prop de la frontera

interface Settings {
  themeId: 'A' | 'B';
  fuelId: string;
  radiusKm: number;
  corridorKm: number;
  seenPrivacyNote?: boolean;
}

interface AppState {
  settings: Settings;
  routes: SavedRoute[];
  location: LatLon | null;
  locationLabel: string | null;
  datasets: Record<string, StationDataset>; // clau `${prov}:${fuelId}`
  loading: boolean;
  error: string | null;
  hydrated: boolean;

  hydrate: () => Promise<void>;
  setTheme: (t: 'A' | 'B') => void;
  setFuel: (fuelId: string) => void;
  setRadius: (km: number) => void;
  dismissPrivacyNote: () => void;
  setLocation: (loc: LatLon, label?: string) => void;
  addRoute: (r: SavedRoute) => void;
  removeRoute: (id: string) => void;
  refresh: () => Promise<void>;
}

export function currentFuel(settings: Settings): FuelProduct {
  return COMMON_FUELS.find((f) => f.id === settings.fuelId) ?? COMMON_FUELS[0];
}

/** Províncies a cobrir: la del punt + veïnes properes (fronteres). */
export function provincesFor(loc: LatLon): string[] {
  const home = provinceAt(PROVINCES, loc.lat, loc.lon);
  if (!home) return [];
  const codes = new Set<string>([home.cod]);
  for (const s of PROVINCES) {
    if (s.cod === home.cod) continue;
    if (distToProvinceKm(loc, s) <= NEIGHBOR_KM) codes.add(s.cod);
  }
  return [...codes];
}

const PERSIST_KEY = 'benzinera:v1';

async function persist(get: () => AppState) {
  const { settings, routes } = get();
  await AsyncStorage.setItem(PERSIST_KEY, JSON.stringify({ settings, routes })).catch(() => {});
}

export const useStore = create<AppState>((set, get) => ({
  settings: { themeId: 'A', fuelId: '1', radiusKm: 25, corridorKm: 1.5 },
  routes: [],
  location: null,
  locationLabel: null,
  datasets: {},
  loading: false,
  error: null,
  hydrated: false,

  hydrate: async () => {
    try {
      const raw = await AsyncStorage.getItem(PERSIST_KEY);
      if (raw) {
        const p = JSON.parse(raw);
        set({ settings: { ...get().settings, ...p.settings }, routes: p.routes ?? [] });
      }
    } catch {}
    set({ hydrated: true });
  },

  setTheme: (themeId) => {
    set({ settings: { ...get().settings, themeId } });
    persist(get);
  },
  setRadius: (radiusKm) => {
    set({ settings: { ...get().settings, radiusKm } });
    persist(get);
  },
  dismissPrivacyNote: () => {
    set({ settings: { ...get().settings, seenPrivacyNote: true } });
    persist(get);
  },
  setFuel: (fuelId) => {
    set({ settings: { ...get().settings, fuelId } });
    persist(get);
    get().refresh();
  },
  setLocation: (location, label) => {
    set({ location, locationLabel: label ?? null });
    get().refresh();
  },
  addRoute: (r) => {
    set({ routes: [...get().routes, r] });
    persist(get);
  },
  removeRoute: (id) => {
    set({ routes: get().routes.filter((r) => r.id !== id) });
    persist(get);
  },

  refresh: async () => {
    const { location, settings, datasets } = get();
    if (!location) return;
    const fuel = currentFuel(settings);
    const provs = provincesFor(location);
    if (provs.length === 0) {
      set({ error: 'Ubicació fora de cobertura (només Espanya).' });
      return;
    }
    const missing = provs.filter((p) => {
      const d = datasets[`${p}:${fuel.id}`];
      return !d || Date.now() - d.fetchedAt > DATASET_TTL_MS;
    });
    if (missing.length === 0) return;
    set({ loading: true, error: null });
    try {
      const results = await Promise.all(missing.map((p) => fetchProvinceStations(p, fuel)));
      const next = { ...get().datasets };
      missing.forEach((p, i) => {
        next[`${p}:${fuel.id}`] = results[i];
      });
      set({ datasets: next, loading: false });
    } catch (e) {
      set({ loading: false, error: 'No s\'han pogut baixar els preus. Comprova la connexió.' });
    }
  },
}));

/** Totes les estacions carregades per a un combustible (funció pura, usar amb useMemo). */
export function stationsFor(datasets: Record<string, StationDataset>, fuelId: string): Station[] {
  return Object.entries(datasets)
    .filter(([k]) => k.endsWith(`:${fuelId}`))
    .flatMap(([, d]) => d.stations);
}

export function datasetTimeFor(datasets: Record<string, StationDataset>, fuelId: string): string | null {
  const times = Object.entries(datasets)
    .filter(([k]) => k.endsWith(`:${fuelId}`))
    .map(([, d]) => d.datasetTime)
    .filter(Boolean);
  return times[0] ?? null;
}
