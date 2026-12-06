import AsyncStorage from '@react-native-async-storage/async-storage';

export interface Fill {
  id: string;
  ts: number; // ms
  litres: number;
  totalEur: number;
  odometerKm: number;
  full: boolean; // dipòsit ple (necessari per al càlcul del consum)
  station?: string;
  zoneAvg?: number; // preu mitjà de la zona (€/l) quan vas omplir: per calcular l'estalvi
}

const KEY = 'benzinera:fillLog:v1';

export async function loadFills(): Promise<Fill[]> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    const arr = raw ? (JSON.parse(raw) as Fill[]) : [];
    return arr.filter((f) => f && f.litres > 0 && f.odometerKm >= 0).sort((a, b) => a.odometerKm - b.odometerKm || a.ts - b.ts);
  } catch {
    return [];
  }
}

const listeners = new Set<() => void>();
/** Avisa quan els ompliments canvien des de fora (p. ex. restaurar una còpia). */
export function onFillsChanged(cb: () => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

export async function saveFills(fills: Fill[], notify = false): Promise<void> {
  await AsyncStorage.setItem(KEY, JSON.stringify(fills));
  if (notify) listeners.forEach((l) => l());
}

/** Consum mitjà (l/100 km) pel mètode de dipòsit ple a ple. null si no hi ha prou dades. */
export function consumptionL100(fills: Fill[]): number | null {
  const s = [...fills].sort((a, b) => a.odometerKm - b.odometerKm || a.ts - b.ts);
  let lastFullOdo: number | null = null;
  let litres = 0;
  let km = 0;
  let lit = 0;
  for (const f of s) {
    if (lastFullOdo !== null) lit += f.litres;
    if (f.full) {
      if (lastFullOdo !== null && f.odometerKm > lastFullOdo) {
        litres += lit;
        km += f.odometerKm - lastFullOdo;
      }
      lastFullOdo = f.odometerKm;
      lit = 0;
    }
  }
  return km >= 50 && litres > 0 ? (litres / km) * 100 : null;
}

export function monthKey(ts: number): string {
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

/** Despesa per mes (més recent primer), últims `n` mesos amb dades. */
export function spendByMonth(fills: Fill[], n = 6): { month: string; eur: number; litres: number }[] {
  const m = new Map<string, { eur: number; litres: number }>();
  for (const f of fills) {
    const k = monthKey(f.ts);
    const cur = m.get(k) ?? { eur: 0, litres: 0 };
    cur.eur += f.totalEur;
    cur.litres += f.litres;
    m.set(k, cur);
  }
  return [...m.entries()].sort((a, b) => (a[0] < b[0] ? 1 : -1)).slice(0, n).map(([month, v]) => ({ month, ...v }));
}

/** Estalvi respecte del preu mitjà de la zona en cada ompliment (només els que tenen mitjana desada). */
export function savings(fills: Fill[]): { total: number; thisMonth: number; avgPaid: number | null; counted: number } {
  const now = monthKey(Date.now());
  let total = 0;
  let thisMonth = 0;
  let counted = 0;
  let eur = 0;
  let lit = 0;
  for (const f of fills) {
    eur += f.totalEur;
    lit += f.litres;
    if (!f.zoneAvg || f.litres <= 0) continue;
    const saved = (f.zoneAvg - f.totalEur / f.litres) * f.litres;
    total += saved;
    counted++;
    if (monthKey(f.ts) === now) thisMonth += saved;
  }
  return { total, thisMonth, avgPaid: lit > 0 ? eur / lit : null, counted };
}
