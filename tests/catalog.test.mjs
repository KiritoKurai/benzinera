// Proves del catàleg de descomptes i la seva frescor. Executar: npx tsx tests/catalog.test.mjs
import { DISCOUNT_CATALOG, offerStatus, applyDiscounts } from '../src/data/discounts.ts';

let fails = 0;
const ok = (cond, msg) => { console.log(cond ? 'PASS' : 'FAIL', msg); if (!cond) fails++; };

// 1. Cada oferta te font i data de verificacio
ok(DISCOUNT_CATALOG.length >= 8, `catalog amb ${DISCOUNT_CATALOG.length} ofertes`);
ok(DISCOUNT_CATALOG.every((o) => o.sourceUrl.startsWith('https://')), 'totes les ofertes tenen font https');
ok(DISCOUNT_CATALOG.every((o) => /^\d{4}-\d{2}-\d{2}$/.test(o.lastVerified)), 'totes tenen data de verificacio ISO');
ok(DISCOUNT_CATALOG.every((o) => o.note.length > 20), 'totes tenen nota explicativa');

// 2. Frescor: caducada, a revisar, vigent
const base = { id: 'x', program: 'X', rotuloMatch: 'X', kind: 'saldo', valueType: 'cts', defaultValue: 5, note: 'n'.repeat(30), sourceUrl: 'https://x.es', lastVerified: '2026-11-01' };
ok(offerStatus(base, new Date('2026-11-11T10:00:00Z')) === 'current', 'oferta recent = vigent');
ok(offerStatus({ ...base, expiresAt: '2026-11-30' }, new Date('2026-12-01T10:00:00Z')) === 'expired', 'passat expiresAt = caducada');
ok(offerStatus({ ...base, expiresAt: '2026-11-30' }, new Date('2026-11-11T10:00:00Z')) === 'current', 'abans de expiresAt = vigent');
ok(offerStatus({ ...base, lastVerified: '2026-09-01' }, new Date('2026-11-11T10:00:00Z')) === 'review', 'mes de 45 dies = a revisar');

// 3. Percentatges: 8% sobre 1,500 EUR/l = 12 c/l de saldo
const st = { id: '1', rotulo: 'CARREFOUR X', address: '', municipio: '', provincia: '', lat: 41, lon: 2, horario: '', price: 1.5 };
const p8 = applyDiscounts(st, [{ id: 'd1', program: 'Carrefour', rotuloMatch: 'CARREFOUR', ctsPerL: 8, valueType: 'pct', kind: 'saldo' }]);
ok(p8.saldoCts === 12 && Math.abs(p8.effectivePrice - 1.5) < 1e-9, `8% de 1,500 = ${p8.saldoCts} c/l saldo, preu intacte`);
// 4. Percentatge immediat resta del preu
const pi = applyDiscounts(st, [{ id: 'd2', program: 'Y', rotuloMatch: 'CARREFOUR', ctsPerL: 10, valueType: 'pct', kind: 'instant' }]);
ok(Math.abs(pi.effectivePrice - 1.35) < 1e-9 && pi.instantCts === 15, '10% immediat sobre 1,500 = 1,350');
// 5. Compatibilitat: sense valueType = cts
const pc = applyDiscounts(st, [{ id: 'd3', program: 'W', rotuloMatch: 'CARREFOUR', ctsPerL: 10, kind: 'saldo' }]);
ok(pc.saldoCts === 10, 'valueType per defecte = cts');
// 6. Moeve: promo documentada a la nota
const moeve = DISCOUNT_CATALOG.find((o) => o.id === 'moeve-gow');
ok(moeve.note.includes('30/11/2026') && moeve.defaultValue === 5, 'Moeve: base 5 c/l amb promo 10 fins 30/11/2026 a la nota');


// 7. No acumulable: dues ofertes saldo sobre la mateixa marca -> s'aplica la millor
const stR = { ...st, rotulo: 'REPSOL SABADELL', price: 1.6 };
const stack = applyDiscounts(stR, [
  { id: 'w', program: 'Waylet', rotuloMatch: 'REPSOL', ctsPerL: 10, kind: 'saldo', lastVerified: '2026-11-11' },
  { id: 'e', program: 'Eroski+Repsol', rotuloMatch: 'REPSOL|CAMPSA', ctsPerL: 4, valueType: 'pct', kind: 'saldo', lastVerified: '2026-11-11' },
]);
ok(stack.saldoCts === 10 && stack.applied.length === 1 && stack.skipped.length === 1, `no acumulable: ${stack.saldoCts} c/l (Waylet), Eroski skipped`);
// 8. Caducat desat: NO s'aplica
const exp = applyDiscounts(stR, [
  { id: 'x', program: 'Promo Vella', rotuloMatch: 'REPSOL', ctsPerL: 20, kind: 'instant', lastVerified: '2026-01-01', expiresAt: '2026-06-01' },
]);
ok(exp.effectivePrice === 1.6 && exp.instantCts === 0 && exp.applied.length === 0, 'descompte caducat no s\'aplica');
// 9. Multi-marca: MOEVE|CEPSA casa ambdos rètols del registre
const moeveSt = { ...st, rotulo: 'E.S.  AVINYÓ   -CEPSA-' };
const mm = applyDiscounts(moeveSt, [{ id: 'm', program: 'Moeve gow', rotuloMatch: 'MOEVE|CEPSA', ctsPerL: 5, kind: 'saldo', lastVerified: '2026-11-11' }]);
ok(mm.saldoCts === 5, 'rotuloMatch amb "|" casa rètols antics CEPSA');
// 10. Personal sense verificar: estat 'personal'
import { savedStatus } from '../src/data/discounts.ts';
ok(savedStatus({ id: 'p', program: 'X', rotuloMatch: 'X', ctsPerL: 5, kind: 'saldo', personal: true }) === 'personal', 'personal = import no verificat');
ok(savedStatus({ id: 'q', program: 'X', rotuloMatch: 'X', ctsPerL: 5, kind: 'saldo', lastVerified: '2026-09-01' }, new Date('2026-11-11T10:00:00Z')) === 'review', 'desat vell = a reconfirmar');


// 11. Cross-type: immediat + saldo de programes diferents NO s'acumulen per defecte
const cross = applyDiscounts(stR, [
  { id: 'i1', program: 'Cupó', rotuloMatch: 'REPSOL', ctsPerL: 5, kind: 'instant', lastVerified: '2026-11-11' },
  { id: 's1', program: 'Waylet', rotuloMatch: 'REPSOL', ctsPerL: 10, kind: 'saldo', lastVerified: '2026-11-11' },
]);
ok(cross.applied.length === 1 && cross.saldoCts === 10 && cross.instantCts === 0, 'cross-type: nomes el millor (saldo 10), cupo skipped');
// 12. Combinacio confirmada per l'usuari (stackWith mutu): s'acumulen
const combo = applyDiscounts(stR, [
  { id: 'a1', program: 'A', rotuloMatch: 'REPSOL', ctsPerL: 5, kind: 'instant', lastVerified: '2026-11-11', stackWith: 'b1' },
  { id: 'b1', program: 'B', rotuloMatch: 'REPSOL', ctsPerL: 10, kind: 'saldo', lastVerified: '2026-11-11', stackWith: 'a1' },
]);
ok(combo.applied.length === 2 && combo.instantCts === 5 && combo.saldoCts === 10, 'stackWith mutu: immediat 5 + saldo 10');
// 12b. stackWith unidireccional NO n'hi ha prou
const oneWay = applyDiscounts(stR, [
  { id: 'a2', program: 'A', rotuloMatch: 'REPSOL', ctsPerL: 5, kind: 'instant', lastVerified: '2026-11-11', stackWith: 'b2' },
  { id: 'b2', program: 'B', rotuloMatch: 'REPSOL', ctsPerL: 10, kind: 'saldo', lastVerified: '2026-11-11' },
]);
ok(oneWay.applied.length === 1, 'stackWith unidireccional no acumula');
// 13. Desat del cataleg amb font vella (>45d) NO s'aplica al calcul
const stale = applyDiscounts(stR, [
  { id: 'st1', program: 'Waylet', rotuloMatch: 'REPSOL', ctsPerL: 10, kind: 'saldo', lastVerified: '2026-09-01' },
]);
ok(stale.saldoCts === 0 && stale.applied.length === 0 && stale.skipped.length === 1, 'desat stale (>45d) exclos del calcul');
// 14. Personal no verificat SI s'aplica (import declarat per l'usuari, etiquetat)
const pers = applyDiscounts(stR, [
  { id: 'p1', program: 'La meva targeta', rotuloMatch: 'REPSOL', ctsPerL: 7, kind: 'saldo', personal: true },
]);
ok(pers.saldoCts === 7 && pers.applied.length === 1, 'personal (import declarat) s\'aplica');

console.log(fails === 0 ? 'ALL PASS (v2)' : `${fails} FAILURES`);
process.exit(fails === 0 ? 0 : 1);
