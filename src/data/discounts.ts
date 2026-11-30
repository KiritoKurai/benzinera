import type { Station } from './types';

export type DiscountKind = 'instant' | 'saldo'; // instant = pagues menys ara; saldo = acumules per després
export type ValueType = 'cts' | 'pct'; // cèntims/litre fixos o percentatge de l'import

export interface UserDiscount {
  id: string;
  program: string; // "Waylet", "La meva targeta", ...
  rotuloMatch: string; // text que ha de contenir el ròtul (majúscules); alternatives amb "|", p.ex. "MOEVE|CEPSA"
  ctsPerL: number; // valor: cèntims/litre (cts) o percentatge (pct), segons valueType
  valueType?: ValueType; // per compatibilitat amb dades antigues: per defecte 'cts'
  kind: DiscountKind;
  note?: string;
  // Procedència i validesa (obligatori per a imports del catàleg; els personals porten personal: true):
  sourceUrl?: string;
  lastVerified?: string; // ISO 'YYYY-MM-DD': quan es va comprovar la font
  expiresAt?: string; // ISO 'YYYY-MM-DD': passada aquesta data, NO s'aplica
  personal?: boolean; // import posat per l'usuari, sense verificació oficial
  addedAt?: string; // ISO: quan l'usuari el va afegir/confirmar
  stackWith?: string; // id d'un altre descompte desat amb què SÍ es pot acumular (combinació confirmada per l'usuari; mútua)
}

/**
 * Oferta del catàleg curada. Regles de frescor ("ha d'estar al dia"):
 * - Cada oferta porta font oficial (sourceUrl), quan diu la font que val (sourceAsOf) i quan ho vam comprovar (lastVerified).
 * - expiresAt passada → l'oferta desapareix de les propostes i, si ja estava desada, DEIXA D'APLICAR-SE.
 * - lastVerified de fa més de CATALOG_REVIEW_DAYS → "a reconfirmar": no es proposa a l'usuari; si ja la té desada, se'n demana reconfirmació.
 * - defaultValue 0 → mai es proposa import; l'usuari escriu el seu (queda marcat com a personal).
 * - informational → punts/regals sense import fix; només informativa.
 * Res d'aquest catàleg s'activa sol: l'usuari afegeix i confirma l'import i les condicions.
 */
export interface CatalogOffer {
  id: string;
  program: string;
  rotuloMatch: string;
  kind: DiscountKind;
  valueType: ValueType;
  defaultValue: number; // c/l (cts) o % (pct); 0 = l'usuari posa l'import
  note: string;
  conditions?: string; // llindars, sostres, targeta bancària requerida, no acumulable...
  sourceUrl: string;
  sourceAsOf?: string; // ISO: data que la font indica/actualització de la pàgina
  lastVerified: string; // ISO: quan ho vam comprovar nosaltres
  expiresAt?: string; // ISO: fi conegut de la promoció
  informational?: boolean;
  watch?: { hash: string }; // sha256 del contingut normalitzat de sourceUrl en l'última revisió; sense watch = no vigilable des de l'app
}

export const CATALOG_REVIEW_DAYS = 45;

export type OfferStatus = 'current' | 'review' | 'expired';

export function offerStatus(
  o: { lastVerified: string; expiresAt?: string },
  now: Date = new Date(),
): OfferStatus {
  if (o.expiresAt && now.getTime() > Date.parse(o.expiresAt + 'T23:59:59Z')) return 'expired';
  if (now.getTime() - Date.parse(o.lastVerified + 'T00:00:00Z') > CATALOG_REVIEW_DAYS * 86400000) return 'review';
  return 'current';
}

// Catàleg verificat a mà l'11/11/2026. Fonts oficials completes a cada entrada.
export const DISCOUNT_CATALOG: CatalogOffer[] = [
  {
    id: 'waylet',
    program: 'Waylet (Repsol)',
    rotuloMatch: 'REPSOL',
    kind: 'saldo',
    valueType: 'cts',
    defaultValue: 10,
    note: "És SALDO per a futures compres, no descompte immediat. Base 10 c/l només amb l'app; 15 amb llum i gas; fins a 40 amb més serveis; fins a 45 amb Tarjeta Waylet + assegurança. Promoció oficial: doble descompte fins al 30/11/2026. Confirma el teu nivell a l'app Waylet.",
    conditions: "Cal pagar amb l'app Waylet. L'import depèn dels productes Repsol contractats (llum, gas...).",
    sourceUrl: 'https://www.repsol.es/particulares/asesoramiento-consumo/consigue-descuentos-en-gasolina-con-waylet/',
    sourceAsOf: '2026-10-08',
    lastVerified: '2026-11-11',
    watch: { hash: 'adee971a292d7d11610f42c95c31a9189e3f520744ca8b3673bb0687501136e8' },
  },
  {
    id: 'moeve-gow',
    program: 'Moeve gow (abans Cepsa)',
    rotuloMatch: 'MOEVE|CEPSA',
    kind: 'saldo',
    valueType: 'cts',
    defaultValue: 5,
    note: "Saldo gow, no descompte immediat. Base oficial: 5 c/l en carburants Star i Óptima. Promoció oficial 'Estamos Contigo': 10 c/l del 15/09 al 30/11/2026; després torna a 5. El registre oficial encara té rètols CEPSA antics: també hi aplica.",
    conditions: 'Límits: 90 l/operació, 270 l/dia, 3 operacions/dia. El saldo caduca si no fas cap operació en 12 mesos.',
    sourceUrl: 'https://www.moeve.es/es/particular/club-gow/preguntas-frecuentes',
    sourceAsOf: '2026-11-09',
    lastVerified: '2026-11-11',
  },
  {
    id: 'mibp',
    program: 'Mi BP',
    rotuloMatch: 'BP',
    kind: 'saldo',
    valueType: 'cts',
    defaultValue: 3,
    note: "Saldo 'Ahorro miBP', no immediat: 3 c/l en tots els repostatges; fins a 10 c/l amb bp Ultimate. El saldo es pot redimir en repostatges futurs (100% amb Ultimate, 20% de l'import amb la resta).",
    conditions: 'Sostre 24 €/mes. El saldo caduca a finals del mes següent. Cal targeta o app miBP.',
    sourceUrl: 'https://mibp.es/es/ahorro_mi_bp',
    lastVerified: '2026-11-11',
    watch: { hash: '2c0b6617fafa2b78435aa22cafa6cdbd0ae8c5edf81dc3d8cbf4006de9e42592' },
  },
  {
    id: 'carrefour',
    program: 'Club Carrefour / ClubPASS',
    rotuloMatch: 'CARREFOUR',
    kind: 'saldo',
    valueType: 'pct',
    defaultValue: 8,
    note: "8% del repostatge acumulat al ChequeAhorro per a compres a Carrefour (no és descompte immediat).",
    conditions: "Cal presentar la targeta del Club, pagar amb ClubPASS o amb l'app Mi Carrefour.",
    sourceUrl: 'https://www.carrefour.es/CLUBCARREFOUR/partners/gasolineras-carrefour/',
    lastVerified: '2026-11-11',
  },
  {
    id: 'alcampo',
    program: 'Tarjeta Alcampo (Automatric)',
    rotuloMatch: 'ALCAMPO',
    kind: 'saldo',
    valueType: 'cts',
    defaultValue: 0,
    note: "L'emissor de la targeta (Oney) anunciava 3 c/l acumulables pagant amb la Tarjeta Alcampo via Automatric, però la pàgina és del 21/10/2025 i no hem trobat confirmació oficial vigent. Posa els cèntims que t'indiqui la teva app.",
    conditions: "Cal la Tarjeta Alcampo (de crèdit, Oney) i pagar via Automatric (reconeixement de matrícula).",
    sourceUrl: 'https://blog.oney.es/consumo-inteligente/ahorra-en-tu-gasolinera-con-la-tarjeta-alcampo/',
    sourceAsOf: '2025-10-21',
    lastVerified: '2026-11-11',
    watch: { hash: '139d1aa8f142403b02fc78da23244f53622d77e876c5714af17e6de95a8cf75a' },
  },
  {
    id: 'eroski-repsol',
    program: 'Eroski club + Repsol Travel',
    rotuloMatch: 'REPSOL|CAMPSA|PETRONOR',
    kind: 'saldo',
    valueType: 'pct',
    defaultValue: 0,
    note: "Retorn a la targeta Eroski club en repostatges a Repsol/Campsa/Petronor: fins al 4% si superes 100 l/mes. Condicional: posa el teu % real.",
    conditions: "Cal targeta de crèdit Eroski club (Santander Consumer) vinculada a Repsol Travel. Límits: 150 l/dia, 2 operacions/dia, 15 operacions/mes. NO acumulable amb altres descomptes del Grup Repsol (p. ex. Waylet): s'aplica només el millor.",
    sourceUrl: 'https://www.eroski.es/tarjeta-de-credito-eroski/promocion-carburante/',
    lastVerified: '2026-11-11',
    watch: { hash: 'da38d0006ced6eca01836b1ed91eadc6847b833e433722aa3cdce2d7aaf31da6' },
  },
  {
    id: 'shell-clubsmart',
    program: 'Shell ClubSmart',
    rotuloMatch: 'SHELL',
    kind: 'saldo',
    valueType: 'cts',
    defaultValue: 0,
    informational: true,
    note: "No és un descompte per litre: acumules 1 punt/l (doble amb V-Power) per canjear per regals del catàleg. Sense import fix calculable.",
    sourceUrl: 'https://clubsmart.disagrupo.es/ConoceTuClub',
    lastVerified: '2026-11-11',
    watch: { hash: '989d5605506ca1776b70c7a35d01755b2050fee71481b9245fc5caafad1c3d76' },
  },
  {
    id: 'mundo-galp',
    program: 'Mundo Galp',
    rotuloMatch: 'GALP',
    kind: 'saldo',
    valueType: 'cts',
    defaultValue: 0,
    informational: true,
    note: "Programa de punts i regals a l'app Mundo Galp; no hi ha descompte fix per litre verificable. Si la teva app t'ofereix un cupó concret, afegeix-lo com a descompte personalitzat.",
    sourceUrl: 'https://www.galp.com/es/mundo-galp',
    lastVerified: '2026-11-11',
  },
];

/** Estat de validesa d'un descompte DESAT de l'usuari. */
export type SavedStatus = 'ok' | 'review' | 'expired' | 'personal';

export function savedStatus(d: UserDiscount, now: Date = new Date()): SavedStatus {
  if (d.expiresAt && now.getTime() > Date.parse(d.expiresAt + 'T23:59:59Z')) return 'expired';
  if (d.personal || !d.lastVerified) return 'personal';
  if (now.getTime() - Date.parse(d.lastVerified + 'T00:00:00Z') > CATALOG_REVIEW_DAYS * 86400000) return 'review';
  return 'ok';
}

export interface PricedStation extends Station {
  basePrice: number; // preu oficial
  effectivePrice: number; // descomptant el millor descompte immediat aplicable
  instantCts: number;
  saldoCts: number;
  applied: UserDiscount[]; // els que S'apliquen (màxim 1 immediat + 1 saldo)
  skipped: UserDiscount[]; // coincideixen per marca però no s'apliquen (caducats o no acumulables)
}

function matches(rotulo: string, d: UserDiscount): boolean {
  return d.rotuloMatch
    .split('|')
    .some((alt) => alt.trim().length > 0 && rotulo.includes(alt.trim().toUpperCase()));
}

function valueCts(price: number, d: UserDiscount): number {
  return (d.valueType ?? 'cts') === 'pct' ? price * d.ctsPerL : d.ctsPerL; // % de l'import per litre → cèntims/l
}

export function applyDiscounts(s: Station, discounts: UserDiscount[]): PricedStation {
  const rot = s.rotulo.toUpperCase();
  const now = new Date();
  const matching = discounts.filter((d) => matches(rot, d));
  // No acumulable per defecte: s'aplica UN SOL descompte per estació (el de més valor), de qualsevol tipus.
  // Excepció: combinació confirmada explícitament per l'usuari (d.stackWith apunta a l'id de l'altra, mútuament).
  const valid = matching.filter((d) => savedStatus(d, now) === 'ok' || savedStatus(d, now) === 'personal');
  const byValue = [...valid].sort((a, b) => valueCts(s.price, b) - valueCts(s.price, a));
  const applied: UserDiscount[] = [];
  if (byValue[0]) {
    applied.push(byValue[0]);
    const partner = byValue.slice(1).find(
      (d) => d.kind !== byValue[0].kind && d.stackWith === byValue[0].id && byValue[0].stackWith === d.id,
    );
    if (partner) applied.push(partner);
  }
  const skipped = matching.filter((d) => !applied.includes(d));
  const instantCts = applied.filter((d) => d.kind === 'instant').reduce((a, d) => a + valueCts(s.price, d), 0);
  const saldoCts = applied.filter((d) => d.kind === 'saldo').reduce((a, d) => a + valueCts(s.price, d), 0);
  return {
    ...s,
    basePrice: s.price,
    effectivePrice: Math.max(0, s.price - instantCts / 100),
    instantCts,
    saldoCts,
    applied,
    skipped,
  };
}

export function applyDiscountsAll(stations: Station[], discounts: UserDiscount[]): PricedStation[] {
  if (discounts.length === 0) {
    return stations.map((s) => ({ ...s, basePrice: s.price, effectivePrice: s.price, instantCts: 0, saldoCts: 0, applied: [], skipped: [] }));
  }
  return stations.map((s) => applyDiscounts(s, discounts));
}
