// Proves de la lògica v2: descomptes, suggeriments nets i historial.
import { applyDiscounts, applyDiscountsAll } from '../src/data/discounts.ts';
import { bestStops } from '../src/data/suggestions.ts';

let failures = 0;
function ok(cond, name) {
  if (cond) console.log('PASS', name);
  else { console.log('FAIL', name); failures++; }
}

const repsol = { id: '1', rotulo: 'REPSOL', address: 'A', municipio: 'M', provincia: 'B', lat: 41.5, lon: 2.1, horario: 'L-D: 24H', price: 1.5 };
const ballenoil = { id: '2', rotulo: 'BALLENOIL', address: 'B', municipio: 'M', provincia: 'B', lat: 41.501, lon: 2.101, horario: '', price: 1.4 };
const waylet = { id: 'd1', program: 'Waylet', rotuloMatch: 'REPSOL', ctsPerL: 10, kind: 'saldo' };
const targeta = { id: 'd2', program: 'Targeta X', rotuloMatch: 'REPSOL', ctsPerL: 5, kind: 'instant' };

// descomptes
let p = applyDiscounts(repsol, [waylet]);
ok(p.effectivePrice === 1.5 && p.saldoCts === 10 && p.instantCts === 0, 'saldo no baixa el preu que pagues ara');
p = applyDiscounts(repsol, [waylet, targeta]);
ok(Math.abs(p.effectivePrice - 1.5) < 1e-9 && p.saldoCts === 10 && p.instantCts === 0, 'per defecte nomes s\'aplica el millor (Waylet saldo 10), la targeta queda skipped');
p = applyDiscounts(repsol, [
  { ...waylet, stackWith: 'd2' },
  { ...targeta, stackWith: 'd1' },
]);
ok(Math.abs(p.effectivePrice - 1.45) < 1e-9 && p.saldoCts === 10, 'combo confirmada (stackWith mutu): immediat + saldo separats');
p = applyDiscounts(ballenoil, [waylet, targeta]);
ok(p.effectivePrice === 1.4 && p.applied.length === 0, 'cap descompte si el ròtul no coincideix');
p = applyDiscounts(repsol, [{ id: 'd3', program: 'X', rotuloMatch: 'repsol', ctsPerL: 3, kind: 'instant' }]);
ok(Math.abs(p.effectivePrice - 1.47) < 1e-9, 'coincidència de ròtul insensible a majúscules');
const all = applyDiscountsAll([repsol], []);
ok(all[0].effectivePrice === 1.5 && all[0].basePrice === 1.5, 'sense descomptes: efectiu = oficial');

// suggeriments: estalvi brut i mínim de 50 cts/dipòsit
const center = { lat: 41.5, lon: 2.1 };
const cara = { ...ballenoil, id: '3', rotulo: 'X', price: 1.5, effectivePrice: 1.5, basePrice: 1.5, instantCts: 0, saldoCts: 0, applied: [], lat: 41.55, lon: 2.15 };
const barata = { ...ballenoil, id: '4', rotulo: 'Y', price: 1.2, effectivePrice: 1.2, basePrice: 1.2, instantCts: 0, saldoCts: 0, applied: [], lat: 41.52, lon: 2.12 };
const opts = { fillLitres: 40, corridorKm: 1.5 };
let sug = bestStops([cara, barata], center, [], 1.5, opts);
ok(sug.length === 1 && sug[0].station.id === '4', 'només suggereix les que milloren la referència');
ok(sug[0].grossSaving > 0 && Math.abs(sug[0].grossSaving - (1.5 - 1.2) * 40) < 1e-9, 'brut = (ref - preu) * litres');
// referència gairebé igual: brut petit -> fora
const gairebe = { ...barata, id: '5', effectivePrice: 1.49, price: 1.49, lat: 41.56, lon: 2.16 };
sug = bestStops([gairebe], center, [], 1.5, opts);
ok(sug.length === 0, 'estalvi brut < 50 cts no es suggereix');
// ruta que hi passa: el desviament compta des del corredor, no des de casa
const ruta = { id: 'r1', name: 'Casa → Feina', origin: { lat: 41.5, lon: 2.1, label: 'a' }, dest: { lat: 41.6, lon: 2.2, label: 'b' }, geometry: [{ lat: 41.5, lon: 2.1 }, { lat: 41.519, lon: 2.119 }, { lat: 41.6, lon: 2.2 }] };
sug = bestStops([barata], center, [ruta], 1.5, opts);
ok(sug.length === 1 && sug[0].kind === 'ruta' && sug[0].detourKm < 1.5, 'parada al corredor de la ruta detectada');
const lluny = { ...barata, id: '6', lat: 42.1, lon: 2.8 };
sug = bestStops([lluny], center, [], 1.5, opts);
ok(sug.length === 0, 'no suggereix anar exprés a >40 km');
sug = bestStops([barata], center, [], null, opts);
ok(sug.length === 0, 'sense referència no hi ha suggeriments');

console.log(failures === 0 ? 'TOTES LES PROVES V2 PASSEN' : `${failures} PROVES FALLEN`);
process.exit(failures === 0 ? 0 : 1);
