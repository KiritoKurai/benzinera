// Prova de la canonada "Comprova fonts" contra les fonts EN VIU. Executar: npx tsx tests/sourcewatch.test.mjs
import crypto from 'node:crypto';
import { normalize } from '../src/data/normalizeHtml.ts';
import { DISCOUNT_CATALOG } from '../src/data/discounts.ts';

let fails = 0;
const ok = (cond, msg) => { console.log(cond ? 'PASS' : 'FAIL', msg); if (!cond) fails++; };

// normalitzacio identica a la usada per als hash base
const h = (html) => crypto.createHash('sha256').update(normalize(html)).digest('hex');
ok(normalize('<html><head><style>a{b:c}</style><script>var x=1;</script></head><body>  hola\n\n món </body></html>') === '<html><head> </head><body> hola món </body></html>', 'normalitzacio treu scripts/styles i colapsa espais');

const watchables = DISCOUNT_CATALOG.filter((o) => o.watch);
ok(watchables.length === 5, `${watchables.length} ofertes vigilables (mibp, waylet, carrefour?, eroski, clubsmart, oney)`);
ok(DISCOUNT_CATALOG.filter((o) => !o.watch).length === 3, '3 no vigilables: carrefour (403), moeve (shell JS), galp (inestable)');

for (const o of watchables) {
  try {
    const res = await fetch(o.sourceUrl, { headers: { 'User-Agent': 'Mozilla/5.0 (Linux; Android 14) Benzinera/1.0' }, signal: AbortSignal.timeout(25000) });
    if (!res.ok) { ok(false, `${o.program}: HTTP ${res.status}`); continue; }
    const same = h(await res.text()) === o.watch.hash;
    ok(same, `${o.program}: font ${same ? 'SENSE CANVIS' : 'CANVIADA'} des de la revisio`);
  } catch (e) {
    ok(false, `${o.program}: error ${String(e).slice(0, 60)}`);
  }
}
console.log(fails === 0 ? 'ALL PASS (sourcewatch)' : `${fails} FAILURES`);
process.exit(fails === 0 ? 0 : 1);
