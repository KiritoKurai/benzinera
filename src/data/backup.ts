import { loadFills, saveFills, type Fill } from './fillLog';
import type { SavedRoute } from './types';
import type { UserDiscount } from './discounts';

/**
 * Còpia de seguretat en text (JSON): ajustos, rutes, favorites, descomptes i ompliments.
 * Es comparteix amb el full de compartir d'Android (Drive, correu, WhatsApp…) i es restaura enganxant-la.
 */
export interface BackupData {
  app: 'PumpDown';
  v: 1;
  createdAt: string;
  settings: Record<string, unknown>;
  routes: SavedRoute[];
  favorites: string[];
  discounts: UserDiscount[];
  fills: Fill[];
}

export async function buildBackup(state: { settings: object; routes: SavedRoute[]; favorites: string[]; discounts: UserDiscount[] }): Promise<string> {
  const data: BackupData = {
    app: 'PumpDown',
    v: 1,
    createdAt: new Date().toISOString(),
    settings: { ...(state.settings as Record<string, unknown>) },
    routes: state.routes,
    favorites: state.favorites,
    discounts: state.discounts,
    fills: await loadFills(),
  };
  return JSON.stringify(data);
}

/** Valida el text enganxat. Retorna les dades o un missatge d'error comprensible. */
export function parseBackup(text: string): { data: BackupData } | { error: string } {
  const t = text.trim();
  const start = t.indexOf('{');
  const end = t.lastIndexOf('}');
  if (start < 0 || end <= start) return { error: 'Això no sembla una còpia de PumpDown.' };
  let d: Partial<BackupData>;
  try {
    d = JSON.parse(t.slice(start, end + 1));
  } catch {
    return { error: 'El text està incomplet o malmès. Copia-la sencera.' };
  }
  if (d.app !== 'PumpDown' || d.v !== 1) return { error: 'Això no és una còpia de PumpDown.' };
  return {
    data: {
      app: 'PumpDown',
      v: 1,
      createdAt: String(d.createdAt ?? ''),
      settings: typeof d.settings === 'object' && d.settings ? d.settings : {},
      routes: Array.isArray(d.routes) ? d.routes : [],
      favorites: Array.isArray(d.favorites) ? d.favorites.map(String) : [],
      discounts: Array.isArray(d.discounts) ? d.discounts : [],
      fills: Array.isArray(d.fills) ? d.fills.filter((f) => f && f.litres > 0) : [],
    },
  };
}

export async function restoreFills(fills: Fill[]): Promise<void> {
  await saveFills(fills, true);
}
