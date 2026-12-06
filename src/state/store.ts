import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { FuelProduct, LatLon, SavedRoute, Station } from '../data/types';
import { COMMON_FUELS } from '../data/fuelCatalog';
import { fetchProvinceStations, type StationDataset } from '../data/ministerio';
import { distToProvinceKm, provinceAt, type ProvinceShape } from '../data/geo';
import type { UserDiscount } from '../data/discounts';
import type { SourceCheck } from '../data/sourceWatch';
import { recordSnapshot } from '../data/history';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const PROVINCES = require('../assets/provinces.json') as ProvinceShape[];

const DATASET_TTL_MS = 15 * 60 * 1000; // els preus es van actualitzant al llarg del dia
const OFFLINE_KEEP_MS = 7 * 24 * 3600 * 1000; // còpia offline: com a molt una setmana
const OFFLINE_MAX_SETS = 8; // i poques províncies (AsyncStorage té límit per entrada)
const NEIGHBOR_KM = 30; // províncies veïnes si som a prop de la frontera

interface Settings {
  themeId: 'A' | 'B';
  fuelId: string;
  radiusKm: number;
  corridorKm: number;
  seenPrivacyNote?: boolean;
  fillLitres: number; // ompliment habitual per als càlculs d'estalvi
  consumptionL100: number; // consum del vehicle per al cost de desviament
  themeAuto?: boolean; // tema clar/fosc segons l'hora del dia
  accentId?: string; // accent personalitzat (ACCENTS de theme.ts)
  livingBg?: boolean; // fons viu amb llums càlides en moviment
  alertsOn?: boolean; // alertes locals de baixada de preu de les favorites
  showRestricted?: boolean; // mostrar estacions de venda restringida (per defecte, amagades)
  alertThreshold?: number; // avisa quan una favorita baixi d'aquest preu (€/l)
  alertGoodDay?: boolean; // avís «bon dia per omplir» (per defecte, actiu)
}

interface AppState {
  settings: Settings;
  routes: SavedRoute[];
  favorites: string[]; // IDs d'estació
  discounts: UserDiscount[];
  mapFit: { ne: { lat: number; lon: number }; sw: { lat: number; lon: number }; tick: number } | null;
  trip: { geometry: LatLon[]; distanceKm: number; durationMin: number; from: LatLon; to: LatLon; toLabel: string; toId?: string } | null; // trajecte actiu cap a una estació (no es persisteix)
  location: LatLon | null;
  locationLabel: string | null;
  locationApproximate: boolean;
  datasets: Record<string, StationDataset>; // clau `${prov}:${fuelId}`
  sourceChecks: Record<string, SourceCheck>; // últim resultat de "Comprova fonts" per oferta
  loading: boolean;
  error: string | null;
  hydrated: boolean;

  hydrate: () => Promise<void>;
  setTheme: (t: 'A' | 'B') => void;
  setThemeAuto: (v: boolean) => void;
  setAccent: (id: string | undefined) => void;
  setLivingBg: (v: boolean) => void;
  setAlertsOn: (v: boolean) => void;
  setFuel: (fuelId: string) => void;
  setRadius: (km: number) => void;
  requestMapFit: (ne: LatLon, sw: LatLon) => void;
  setTrip: (t: AppState['trip']) => void;
  setFill: (litres: number) => void;
  setConsumption: (l100: number) => void;
  setShowRestricted: (v: boolean) => void;
  setAlertThreshold: (v: number | undefined) => void;
  setAlertGoodDay: (v: boolean) => void;
  dismissPrivacyNote: () => void;
  setLocation: (loc: LatLon, label?: string, approximate?: boolean) => void;
  addRoute: (r: SavedRoute) => void;
  removeRoute: (id: string) => void;
  toggleFavorite: (stationId: string) => void;
  addDiscount: (d: UserDiscount) => void;
  removeDiscount: (id: string) => void;
  restoreBackup: (d: { settings: Record<string, unknown>; routes: SavedRoute[]; favorites: string[]; discounts: UserDiscount[] }) => void;
  setSourceCheck: (c: SourceCheck) => void;
  refresh: (force?: boolean) => Promise<void>;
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

const PERSIST_KEY = 'benzinera:v2';

async function persist(get: () => AppState) {
  const { settings, routes, favorites, discounts, sourceChecks, datasets } = get();
  // Còpia offline: els datasets del combustible actiu (els més recents, com a molt d'una setmana).
  // Abans només es guardaven els de <15 min, i al cap d'un quart d'hora l'app ja no tenia preus
  // sense connexió i les alertes en segon pla no trobaven les províncies de les favorites.
  const keep = Object.entries(datasets)
    .filter(([k, d]) => k.endsWith(`:${settings.fuelId}`) && Date.now() - d.fetchedAt < OFFLINE_KEEP_MS)
    .sort((a, b) => b[1].fetchedAt - a[1].fetchedAt)
    .slice(0, OFFLINE_MAX_SETS);
  await AsyncStorage.setItem(PERSIST_KEY, JSON.stringify({ settings, routes, favorites, discounts, sourceChecks, datasets: Object.fromEntries(keep) })).catch(() => {});
}

export const useStore = create<AppState>((set, get) => ({
  settings: { themeId: 'A', fuelId: '1', radiusKm: 25, corridorKm: 1.5, fillLitres: 40, consumptionL100: 7 },
  routes: [],
  favorites: [],
  discounts: [],
  location: null,
  locationLabel: null,
  locationApproximate: false,
  datasets: {},
  sourceChecks: {},
  mapFit: null,
  trip: null,
  loading: false,
  error: null,
  hydrated: false,

  hydrate: async () => {
    try {
      const raw = await AsyncStorage.getItem(PERSIST_KEY);
      if (raw) {
        const p = JSON.parse(raw);
        set({
          settings: { ...get().settings, ...p.settings },
          routes: p.routes ?? [],
          favorites: p.favorites ?? [],
          discounts: p.discounts ?? [],
          sourceChecks: p.sourceChecks ?? {},
          // Datasets antics sense idMunicipio (camp afegit per a l'històric oficial) es CONSERVEN:
          // els preus segueixen sent servibles offline; la fitxa marca l'històric com a no disponible
          // fins a la propera baixada fresca (fetchOfficialHistory retorna 'legacy').
          datasets: (p.datasets ?? {}) as Record<string, StationDataset>,
        });
      }
    } catch {}
    set({ hydrated: true });
  },

  setTheme: (themeId) => {
    set({ settings: { ...get().settings, themeId, themeAuto: false } });
    persist(get);
  },
  setThemeAuto: (v) => {
    set({ settings: { ...get().settings, themeAuto: v } });
    persist(get);
  },
  setAccent: (id) => {
    set({ settings: { ...get().settings, accentId: id } });
    persist(get);
  },
  setAlertsOn: (v) => {
    set({ settings: { ...get().settings, alertsOn: v } });
    persist(get);
  },
  setLivingBg: (v) => {
    set({ settings: { ...get().settings, livingBg: v } });
    persist(get);
  },
  requestMapFit: (ne: LatLon, sw: LatLon) => {
    set({ mapFit: { ne, sw, tick: Date.now() } });
  },
  setTrip: (t) => {
    set({ trip: t });
  },
  setRadius: (radiusKm) => {
    set({ settings: { ...get().settings, radiusKm } });
    persist(get);
  },
  setFill: (fillLitres) => {
    set({ settings: { ...get().settings, fillLitres } });
    persist(get);
  },
  setConsumption: (consumptionL100) => {
    set({ settings: { ...get().settings, consumptionL100 } });
    persist(get);
  },
  setShowRestricted: (showRestricted) => {
    set({ settings: { ...get().settings, showRestricted } });
    persist(get);
  },
  setAlertThreshold: (alertThreshold) => {
    set({ settings: { ...get().settings, alertThreshold } });
    persist(get);
  },
  setAlertGoodDay: (alertGoodDay) => {
    set({ settings: { ...get().settings, alertGoodDay } });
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
  setLocation: (location, label, approximate) => {
    set({ location, locationLabel: label ?? null, locationApproximate: approximate ?? false });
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
  toggleFavorite: (stationId) => {
    const f = get().favorites;
    set({ favorites: f.includes(stationId) ? f.filter((x) => x !== stationId) : [...f, stationId] });
    persist(get);
  },
  addDiscount: (d) => {
    // afegir/reafegir un programa reconfirma l'import: neteja un eventual avís de font canviada
    const checks = { ...get().sourceChecks };
    for (const [k, c] of Object.entries(checks)) if (c.program === d.program && c.result === 'changed') delete checks[k];
    set({ discounts: [...get().discounts, d], sourceChecks: checks });
    persist(get);
  },
  setSourceCheck: (c) => {
    set({ sourceChecks: { ...get().sourceChecks, [c.offerId]: c } });
    persist(get);
  },
  removeDiscount: (id) => {
    set({ discounts: get().discounts.filter((d) => d.id !== id) });
    persist(get);
  },

  restoreBackup: (d) => {
    // els ajustos de la còpia s'apliquen a sobre dels actuals (camps nous queden amb el seu valor per defecte)
    set({
      settings: { ...get().settings, ...(d.settings as Partial<Settings>), seenPrivacyNote: true },
      routes: d.routes,
      favorites: d.favorites,
      discounts: d.discounts,
    });
    persist(get);
    get().refresh();
  },
  refresh: async (force = false) => {
    if (!get().location) return;
    // Una sola baixada alhora: si n'hi ha una en marxa (p. ex. canvi de combustible i de posició
    // gairebé simultanis), esperem i tornem a avaluar amb l'estat nou en lloc de duplicar peticions.
    if (inFlight) {
      await inFlight;
      return get().refresh(force);
    }
    const job = doRefresh(force).finally(() => {
      if (inFlight === job) inFlight = null;
    });
    inFlight = job;
    await job;
  },
}));

let inFlight: Promise<void> | null = null;

async function doRefresh(force: boolean): Promise<void> {
  const get = useStore.getState;
  const set = useStore.setState;
  {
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
      return force || !d || Date.now() - d.fetchedAt > DATASET_TTL_MS;
    });
    if (missing.length === 0) {
      if (get().error) set({ error: null });
      return;
    }
    set({ loading: true, error: null });
    try {
      const results = await Promise.all(missing.map((p) => fetchProvinceStations(p, fuel)));
      const next = { ...get().datasets };
      missing.forEach((p, i) => {
        next[`${p}:${fuel.id}`] = results[i];
        // historial local de preus (només al mòbil): base de les estadístiques
        recordSnapshot(results[i].stations, fuel.id, results[i].fetchedAt);
      });
      set({ datasets: next, loading: false });
      persist(get);
    } catch (e) {
      // Si hi ha dades guardades per a aquesta consulta, l'error és "offline amb cache":
      // la UI mostra un bàner explícit amb l'antiguitat real de baixada i la data del Ministeri.
      const hasCached = missing.some((p) => get().datasets[`${p}:${fuel.id}`]);
      set({
        loading: false,
        error: hasCached
          ? 'Sense connexió: mostrant preus guardats.'
          : 'No s\'han pogut baixar els preus. Comprova la connexió.',
      });
    }
  }
}

/** Totes les estacions carregades per a un combustible (funció pura, usar amb useMemo). */
/**
 * Estacions del combustible. Per defecte s'amaguen les de venda restringida (cooperatives, socis…):
 * no hi pot posar benzina qualsevol i sovint són les «més barates», cosa que enganyava el rànquing.
 */
export function stationsFor(datasets: Record<string, StationDataset>, fuelId: string, showRestricted = false): Station[] {
  const all = Object.entries(datasets)
    .filter(([k]) => k.endsWith(`:${fuelId}`))
    .flatMap(([, d]) => d.stations);
  return showRestricted ? all : all.filter((s) => !s.restricted);
}

/**
 * Cost real d'omplir: litres × preu efectiu + anada i tornada fins a l'estació amb el consum del cotxe.
 * (Aproximació en línia recta ×1,3 per carretera.)
 */
export function realFillCost(effectivePrice: number, distKm: number, litres: number, consumptionL100: number): { total: number; trip: number } {
  const trip = 2 * distKm * 1.3 * (consumptionL100 / 100) * effectivePrice;
  return { total: litres * effectivePrice + trip, trip };
}

export function datasetTimeFor(datasets: Record<string, StationDataset>, fuelId: string): string | null {
  // el més recent (els datasets antics d'una altra zona no han de dir l'hora)
  const best = Object.entries(datasets)
    .filter(([k, d]) => k.endsWith(`:${fuelId}`) && d.datasetTime)
    .sort((a, b) => b[1].fetchedAt - a[1].fetchedAt)[0];
  return best ? best[1].datasetTime : null;
}

/** Hora de la baixada més recent per a un combustible (ms) o null. */
export function fetchedAtFor(datasets: Record<string, StationDataset>, fuelId: string): number | null {
  const times = Object.entries(datasets)
    .filter(([k]) => k.endsWith(`:${fuelId}`))
    .map(([, d]) => d.fetchedAt);
  return times.length ? Math.max(...times) : null;
}

/** Descomptes que entren al càlcul: fora els de programa amb font CANVIADA des de la revisió
 *  (l'usuari ha de reconfirmar l'import reafegint-lo). Els imports personals es mantenen com a personals. */
export function activeDiscounts(discounts: UserDiscount[], sourceChecks: Record<string, SourceCheck>): UserDiscount[] {
  const changedPrograms = new Set(Object.values(sourceChecks).filter((c) => c.result === 'changed').map((c) => c.program));
  return discounts.filter((d) => d.personal || !changedPrograms.has(d.program));
}

/** Programes amb font canviada (per a avisos a la UI). */
export function changedPrograms(sourceChecks: Record<string, SourceCheck>): Set<string> {
  return new Set(Object.values(sourceChecks).filter((c) => c.result === 'changed').map((c) => c.program));
}
