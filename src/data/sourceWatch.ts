import * as Crypto from 'expo-crypto';
import { normalize } from './normalizeHtml';
import { DISCOUNT_CATALOG, type CatalogOffer } from './discounts';

/**
 * Vigilància de fonts de descomptes. Detecta CANVIS a la pàgina oficial des de l'última revisió
 * manual; NO verifica imports ni renueva la data de verificació. Limitacions conegudes:
 * - Un canvi de disseny irrellevant també marca "canviat" (millor fals positiu que fals negatiu).
 * - Contingut carregat per JS després del HTML inicial no es veu (p. ex. el FAQ de Moeve): no vigilable.
 * - Fonts amb anti-bot (Carrefour) no es poden comprovar des del dispositiu.
 */

export type SourceCheckResult = 'same' | 'changed' | 'unavailable';

export interface SourceCheck {
  offerId: string;
  program: string;
  result: SourceCheckResult;
  at: string; // ISO
}

const UA = 'Mozilla/5.0 (Linux; Android 14) Benzinera/1.0';

export async function checkSource(o: CatalogOffer): Promise<SourceCheck> {
  const base: Omit<SourceCheck, 'result'> = { offerId: o.id, program: o.program, at: new Date().toISOString() };
  if (!o.watch) return { ...base, result: 'unavailable' };
  try {
    const res = await fetch(o.sourceUrl, { headers: { 'User-Agent': UA } });
    if (!res.ok) return { ...base, result: 'unavailable' };
    const html = await res.text();
    const digest = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, normalize(html));
    return { ...base, result: digest === o.watch.hash ? 'same' : 'changed' };
  } catch {
    return { ...base, result: 'unavailable' };
  }
}

export async function checkAllWatchable(
  onOne: (c: SourceCheck) => void,
): Promise<SourceCheck[]> {
  const out: SourceCheck[] = [];
  for (const o of DISCOUNT_CATALOG) {
    const c = await checkSource(o);
    out.push(c);
    onOne(c);
  }
  return out;
}
