import React from 'react';
import { FlexWidget, TextWidget, SvgWidget, type WidgetRepresentation, type WidgetInfo } from 'react-native-android-widget';
import type { WidgetSnapshot, SnapStation } from './snapshot';

/**
 * Widget «Preus», adaptable a la mida que li donis:
 *  - 1 fila d'alt (o molt estret): una sola línia «Petroprix · 3,2 km   1,199»
 *  - 2 files: capçalera + la més barata en gran
 *  - més alt: a sota, la llista de les següents més barates (★ = favorita) fins a omplir l'espai
 * Tocar-lo obre l'app. Versió clara i fosca segons el tema del mòbil.
 */
type Pal = { bg: `#${string}`; text: `#${string}`; soft: `#${string}`; accent: `#${string}`; line: `#${string}` };
const DARK: Pal = { bg: '#0f1726', text: '#eef3fb', soft: '#93a3bd', accent: '#4ade9f', line: '#22304a' };
const LIGHT: Pal = { bg: '#ffffff', text: '#271e16', soft: '#86705a', accent: '#16a34a', line: '#ece3d5' };
const STAR = '#f5b83d';

const f3 = (n: number) => n.toFixed(3).replace('.', ',');
const km = (n: number) => `${n.toFixed(1).replace('.', ',')} km`;
const title = (s: string) =>
  s
    .toLowerCase()
    .split(' ')
    .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : w))
    .join(' ');

function ago(ts: number): string {
  const min = Math.round((Date.now() - ts) / 60000);
  if (min < 1) return 'ara';
  if (min < 60) return `fa ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `fa ${h} h`;
  return `fa ${Math.round(h / 24)} d`;
}

const pumpSvg = (c: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="${c}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="3.5" width="10" height="17" rx="2.4"/><path d="M6.8 7.5h4.4M3 20.5h12M14 9.5h1.6a1.9 1.9 0 0 1 1.9 1.9v4.4a1.5 1.5 0 0 0 3 0V8.2L18 5.5"/></svg>`;

function Badge({ p, size }: { p: Pal; size: number }) {
  return (
    <FlexWidget style={{ backgroundColor: p.accent, borderRadius: Math.round(size * 0.34), width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <SvgWidget svg={pumpSvg(p.bg)} style={{ width: Math.round(size * 0.62), height: Math.round(size * 0.62) }} />
    </FlexWidget>
  );
}

function diffText(snap: WidgetSnapshot, c: SnapStation): string {
  if (!snap.avg) return km(c.distKm);
  const cts = Math.round((snap.avg - c.price) * 1000) / 10;
  return cts >= 0.5 ? `${km(c.distKm)} · ${String(cts).replace('.', ',')} c/l < mitjana` : km(c.distKm);
}

/** Línia de la llista inferior. */
function ListRow({ s, p, fav }: { s: SnapStation; p: Pal; fav: boolean }) {
  return (
    <FlexWidget style={{ flexDirection: 'row', alignItems: 'center', width: 'match_parent', height: 24 }}>
      {fav ? <TextWidget text="★ " style={{ fontSize: 11, color: STAR }} /> : null}
      <TextWidget text={`${title(s.name)}`} maxLines={1} truncate="END" style={{ fontSize: 12.5, color: p.text, fontWeight: '600' }} />
      <TextWidget text={`  ${km(s.distKm)}`} maxLines={1} style={{ fontSize: 11.5, color: p.soft }} />
      <FlexWidget style={{ flex: 1 }} />
      <TextWidget text={f3(s.price)} style={{ fontSize: 13.5, color: p.text, fontWeight: '800' }} />
    </FlexWidget>
  );
}

/** 1 fila: tot en una línia. */
function Compact({ snap, p, narrow }: { snap: WidgetSnapshot | null; p: Pal; narrow: boolean }) {
  const c = snap?.cheapest;
  return (
    <FlexWidget
      clickAction="OPEN_APP"
      accessibilityLabel="Obre PumpDown"
      style={{ height: 'match_parent', width: 'match_parent', backgroundColor: p.bg, borderRadius: 20, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center' }}
    >
      {narrow ? null : <Badge p={p} size={26} />}
      {c ? (
        <FlexWidget style={{ flex: 1, flexDirection: 'column', marginLeft: narrow ? 0 : 10 }}>
          <TextWidget text={title(c.name)} maxLines={1} truncate="END" style={{ fontSize: 13.5, color: p.text, fontWeight: '800' }} />
          <TextWidget text={`${snap?.fuelShort ?? ''} · ${km(c.distKm)}`} maxLines={1} style={{ fontSize: 11, color: p.soft }} />
        </FlexWidget>
      ) : (
        <TextWidget text="Obre l'app" style={{ fontSize: 12.5, color: p.soft, marginLeft: 10 }} />
      )}
      {c ? <TextWidget text={f3(c.price)} style={{ fontSize: narrow ? 20 : 24, color: p.accent, fontWeight: '800', marginLeft: 6 }} /> : null}
    </FlexWidget>
  );
}

function Full({ snap, p, rows }: { snap: WidgetSnapshot | null; p: Pal; rows: number }) {
  const c = snap?.cheapest;
  const fav = new Set(snap?.favorites ?? []);
  // llista: favorites primer (si n'hi ha), després les següents més barates; sense repetir la principal
  const extra: SnapStation[] = [];
  if (snap) {
    const seen = new Set<string>([c?.id ?? '']);
    for (const s of [...snap.favs, ...(snap.top ?? [])]) {
      if (seen.has(s.id)) continue;
      seen.add(s.id);
      extra.push(s);
    }
  }
  const list = extra.slice(0, rows);
  return (
    <FlexWidget
      clickAction="OPEN_APP"
      accessibilityLabel="Obre PumpDown"
      style={{ height: 'match_parent', width: 'match_parent', backgroundColor: p.bg, borderRadius: 22, paddingHorizontal: 14, paddingVertical: 12, flexDirection: 'column' }}
    >
      <FlexWidget style={{ flexDirection: 'row', alignItems: 'center', width: 'match_parent' }}>
        <Badge p={p} size={22} />
        <TextWidget text={`  ${snap?.fuelShort ?? 'PumpDown'}`} style={{ fontSize: 12.5, color: p.text, fontWeight: '800' }} />
        <TextWidget text="  ·  LA MÉS BARATA" style={{ fontSize: 10, color: p.accent, fontWeight: '800' }} />
        <FlexWidget style={{ flex: 1 }} />
        <TextWidget text={snap ? ago(snap.updatedAt) : ''} style={{ fontSize: 10.5, color: p.soft }} />
      </FlexWidget>

      {c && snap ? (
        <FlexWidget style={{ flexDirection: 'row', alignItems: 'center', width: 'match_parent', marginTop: 6 }}>
          <FlexWidget style={{ flex: 1, flexDirection: 'column' }}>
            <TextWidget text={title(c.name)} maxLines={1} truncate="END" style={{ fontSize: 16, color: p.text, fontWeight: '800' }} />
            <TextWidget text={diffText(snap, c)} maxLines={1} truncate="END" style={{ fontSize: 11.5, color: p.soft }} />
          </FlexWidget>
          <TextWidget text={f3(c.price)} style={{ fontSize: 30, color: p.accent, fontWeight: '800' }} />
        </FlexWidget>
      ) : (
        <TextWidget text="Obre l'app per carregar els preus de la teva zona." style={{ fontSize: 13, color: p.soft, marginTop: 8 }} />
      )}

      {list.length > 0 && (
        <FlexWidget style={{ flexDirection: 'column', width: 'match_parent', marginTop: 8, borderTopWidth: 1, borderTopColor: p.line, paddingTop: 4 }}>
          {list.map((s) => (
            <ListRow key={s.id} s={s} p={p} fav={fav.has(s.id)} />
          ))}
        </FlexWidget>
      )}
    </FlexWidget>
  );
}

/** Tria el disseny segons la mida real del widget (dp). Sense mida coneguda: el de 2 files. */
export function renderPumpWidget(snap: WidgetSnapshot | null, info?: Pick<WidgetInfo, 'width' | 'height'>): WidgetRepresentation {
  const h = info?.height ?? 120;
  const w = info?.width ?? 300;
  const compact = h < 96;
  const narrow = w < 170;
  // capçalera ~34 + principal ~50 + separador ~14 + padding 24; cada fila de la llista fa 24
  const rows = Math.max(0, Math.floor((h - 34 - 50 - 14 - 24) / 24));
  const body = (p: Pal) => (compact || narrow ? <Compact snap={snap} p={p} narrow={narrow} /> : <Full snap={snap} p={p} rows={rows} />);
  return { light: body(LIGHT), dark: body(DARK) };
}
