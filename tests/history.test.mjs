// Regressió: dues estacions del MATEIX municipi NO poden compartir sèrie històrica.
// Abans del fix la clau de cache era municipi|fuel|dia (sense id d'estació) i la segona
// estació consultada heretava la sèrie de la primera (bug vist al mòbil del Gerard:
// la fitxa del Repsol mostrava la sèrie del Petroprix).
// Executar: npx tsx tests/history.test.mjs
import { fetchOfficialHistory } from '../src/data/ministerio.ts';
import { COMMON_FUELS } from '../src/data/fuelCatalog.ts';

const G95 = COMMON_FUELS[0];
let fails = 0;
const ok = (cond, msg) => { console.log(cond ? 'PASS' : 'FAIL', msg); if (!cond) fails++; };

// Preu per estació i dia: A puja de 1.70, B de 1.30 (clarament diferents)
const priceFor = (id, day) => (id === '2799' ? 1.7 + day * 0.001 : 1.3 + day * 0.001);
globalThis.fetch = async (url) => {
  const m = String(url).match(/FiltroMunicipioProducto\/(\d{2})-(\d{2})-(\d{4})\/915\/1/);
  if (!m) throw new Error('URL inesperada: ' + url);
  const day = Number(m[1]);
  const rows = ['2799', '12628'].map((id) => ({ IDEESS: id, PrecioProducto: priceFor(id, day).toFixed(3).replace('.', ',') }));
  return { ok: true, json: async () => ({ ListaEESSPrecio: rows }) };
};

const repsol = { id: '2799', idMunicipio: '915' };
const petroprix = { id: '12628', idMunicipio: '915' };

const hA = await fetchOfficialHistory(repsol, G95, 5);
const hB = await fetchOfficialHistory(petroprix, G95, 5);
ok(Array.isArray(hA) && hA.length === 5, `sèrie Repsol: ${hA?.length} dies`);
ok(Array.isArray(hB) && hB.length === 5, `sèrie Petroprix: ${hB?.length} dies`);
ok(hA.every((p) => p.price > 1.6), `la sèrie del Repsol és la seva (${hA?.[0]?.price}…)`);
ok(hB.every((p) => p.price < 1.4), `la sèrie del Petroprix és la seva (${hB?.[0]?.price}…)`);
ok(hA[hA.length - 1].price !== hB[hB.length - 1].price, 'últims preus diferents entre estacions del mateix municipi');

const legacy = await fetchOfficialHistory({ id: '1', idMunicipio: '' }, G95, 3);
ok(legacy === 'legacy', "estació legacy (sense idMunicipio) -> 'legacy'");

process.exit(fails ? 1 : 0);
