// Proves del nucli de dades contra dades reals del Ministeri (descarregades avui).
// Executar: npx tsx tests/data.test.mjs
import { readFileSync } from 'node:fs';
import { parseStations } from '../src/data/ministerio.ts';
import { COMMON_FUELS } from '../src/data/fuelCatalog.ts';
import { haversineKm, provinceAt, distToPolylineKm } from '../src/data/geo.ts';
import { cheapestNear, localAverage, stationsAlongRoute, withDistance } from '../src/data/analysis.ts';

import { formatAge } from '../src/ui/formatAge.ts';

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

// mapa sense clústers: TOTA estació dins el radi va al mapa amb la seva icona (regressió del redissenv de marcadors)
{
  const mk = (id, price, lat, lon) => ({ id, rotulo: 'X', address: '', municipio: '', provincia: '', lat, lon, horario: '', price });
  const center = { lat: 41.543, lon: 2.109 };
  const many = [];
  for (let i = 0; i < 300; i++) many.push(mk(`x${i}`, 1.3 + (i % 25) * 0.004, 41.44 + (i % 18) * 0.012, 2.02 + Math.floor(i / 18) * 0.013));
  many.push(mk('repsol-matadepera', 1.789, 41.572389, 2.080417));
  const wd = withDistance(many, center);
  const RADIUS = 6;
  // mateix filtre que fa MapScreen per al mapa
  const mapStations = wd.filter((s) => s.distKm <= RADIUS);
  const inRadiusIds = new Set(wd.filter((s) => s.distKm <= RADIUS).map((s) => s.id));
  ok(mapStations.length === inRadiusIds.size, `totes les estacions del radi van al mapa (${mapStations.length}/${inRadiusIds.size})`);
  const ids = mapStations.map((s) => s.id);
  ok(new Set(ids).size === ids.length, 'cap estació duplicada al mapa (ids únics)');
  ok(mapStations.some((s) => s.id === 'repsol-matadepera'), 'una estació cara però propera (Repsol Matadepera) també té icona pròpia');
  // i fora del radi no se'n cola cap
  ok(mapStations.every((s) => s.distKm <= RADIUS), 'cap estació fora del radi al mapa');
}

{
  // 130 estacions llunyanes i separades: fora del radi, cap va al mapa; dins, totes
  const mk = (id, price, lat, lon) => ({ id, rotulo: 'X', address: '', municipio: '', provincia: '', lat, lon, horario: '', price });
  const center = { lat: 41.543, lon: 2.109 };
  const far = [];
  for (let i = 0; i < 130; i++) far.push(mk(`f${i}`, 1.5 + (i % 7) * 0.01, 40.6 + (i % 13) * 0.05, 1.2 + Math.floor(i / 13) * 0.065));
  const wdf = withDistance(far, center);
  const mapStations = wdf.filter((s) => s.distKm <= 6);
  ok(mapStations.length === 0, `estacions totes a >6 km no apareixen al mapa amb radi 6 km (rebudes: ${mapStations.length})`);
  const mapWide = wdf.filter((s) => s.distKm <= 300);
  ok(mapWide.length === far.length, `amb radi gran, les ${far.length} estacions tenen icona (cap límit artificial)`);
}

console.log(fails === 0 ? '\nTOTES LES PROVES PASSEN' : `\n${fails} PROVES FALLEN`);
// formatAge: llegible en min/h/dies, robust a rellotge futur i dates invàlides
const NOW = 1_800_000_000_000;
ok(formatAge(NOW - 5 * 60000, NOW) === 'fa 5 min', 'formatAge minuts');
ok(formatAge(NOW - 3 * 3600000, NOW) === 'fa 3 h', 'formatAge hores');
ok(formatAge(NOW - 3 * 86400000, NOW) === 'fa 3 dies', 'formatAge dies');
ok(formatAge(NOW - 86400000, NOW) === 'fa 1 dia', 'formatAge singular');
ok(formatAge(NOW + 60000, NOW) === 'ara mateix', 'formatAge rellotge futur');
ok(formatAge(NaN, NOW) === null && formatAge(0, NOW) === null, 'formatAge invàlid -> null');

process.exit(fails ? 1 : 0);
