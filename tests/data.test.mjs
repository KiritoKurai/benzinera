// Proves del nucli de dades contra dades reals del Ministeri (descarregades avui).
// Executar: npx tsx tests/data.test.mjs
import { readFileSync } from 'node:fs';
import { parseStations } from '../src/data/ministerio.ts';
import { COMMON_FUELS } from '../src/data/fuelCatalog.ts';
import { haversineKm, provinceAt, distToPolylineKm } from '../src/data/geo.ts';
import { cheapestNear, localAverage, stationsAlongRoute } from '../src/data/analysis.ts';

const G95 = COMMON_FUELS[0];
let fails = 0;
const ok = (cond, msg) => { console.log(cond ? 'PASS' : 'FAIL', msg); if (!cond) fails++; };

// 1. Parseig de dades reals (Barcelona, G95E5)
const raw = JSON.parse(readFileSync('/tmp/bcn95.json', 'utf8'));
const ds = parseStations(raw, G95);
ok(ds.stations.length > 700, `parseja ${ds.stations.length} estacions de BCN amb G95E5`);
ok(ds.datasetTime.length > 0, `dataset amb data: ${ds.datasetTime}`);
ok(ds.stations.every((s) => s.price > 0.8 && s.price < 3), 'preus dins de rang plausible');
ok(ds.stations.every((s) => s.lat > 40 && s.lat < 43), 'latituds dins de BCN');

// 2. Província offline per coordenades
const shapes = JSON.parse(readFileSync(new URL('../src/assets/provinces.json', import.meta.url)));
ok(shapes.length === 52, `${shapes.length} províncies carregades`);
const sabadell = provinceAt(shapes, 41.543, 2.109);
ok(sabadell?.cod === '08', `Sabadell -> província ${sabadell?.cod} (${sabadell?.name})`);
const bilbao = provinceAt(shapes, 43.263, -2.935);
ok(bilbao?.cod === '48', `Bilbao -> ${bilbao?.cod}`);
const mar = provinceAt(shapes, 41.0, 3.5);
ok(mar === null, 'mar Mediterrani -> cap província');

// 3. Distàncies i rànquing
const km = haversineKm({ lat: 41.543, lon: 2.109 }, { lat: 41.535, lon: 2.11 });
ok(km > 0.7 && km < 1.1, `haversine Sabadell-centre: ${km.toFixed(2)} km`);

const near = cheapestNear(ds.stations, { lat: 41.543, lon: 2.109 }, 6, 10);
ok(near.length === 10 && near[0].price <= near[9].price, `top10 ordenat, primera ${near[0].rotulo} ${near[0].price}`);

const avg = localAverage(ds.stations, { lat: 41.543, lon: 2.109 }, 8);
ok(avg !== null && avg > 1.3 && avg < 2.0, `mitjana local ${avg?.toFixed(3)}`);

// 4. Corredor de ruta (línia recta inventada Sabadell nord-sud)
const route = {
  id: 'r1', name: 'test',
  origin: { lat: 41.57, lon: 2.1, label: 'A' },
  dest: { lat: 41.52, lon: 2.1, label: 'B' },
  geometry: [{ lat: 41.57, lon: 2.1 }, { lat: 41.545, lon: 2.1 }, { lat: 41.52, lon: 2.1 }],
};
const d = distToPolylineKm({ lat: 41.545, lon: 2.108 }, route.geometry);
ok(d > 0.5 && d < 0.9, `distància a polilínia ${d.toFixed(2)} km`);
const matches = stationsAlongRoute(ds.stations, route, avg, 1.5);
ok(matches.length > 0, `${matches.length} estacions al corredor més barates que la mitjana`);
ok(matches.every((m) => m.station.price <= avg), 'totes <= mitjana local');

console.log(fails === 0 ? '\nTOTES LES PROVES PASSEN' : `\n${fails} PROVES FALLEN`);
process.exit(fails === 0 ? 0 : 1);
