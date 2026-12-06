import React from 'react';
import { FlexWidget, TextWidget, SvgWidget, type WidgetRepresentation } from 'react-native-android-widget';
import type { WidgetSnapshot, SnapStation } from './snapshot';

/**
 * Widget «Preus» (4×2): la més barata a prop amb el preu gran, i fins a 2 favorites.
 * Tocar-lo obre l'app. Té versió clara i fosca (segons el tema del mòbil).
 */
type Pal = { bg: `#${string}`; text: `#${string}`; soft: `#${string}`; accent: `#${string}`; chip: `#${string}`; line: `#${string}` };
const DARK: Pal = { bg: '#0f1726', text: '#eef3fb', soft: '#93a3bd', accent: '#4ade9f', chip: '#18233a', line: '#22304a' };
const LIGHT: Pal = { bg: '#ffffff', text: '#271e16', soft: '#86705a', accent: '#16a34a', chip: '#f4eee4', line: '#ece3d5' };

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

function FavRow({ s, p }: { s: SnapStation; p: Pal }) {
  return (
    <FlexWidget style={{ flexDirection: 'row', alignItems: 'center', width: 'match_parent', marginTop: 5 }}>
      <TextWidget text="★ " style={{ fontSize: 11, color: '#f5b83d' }} />
      <TextWidget text={`${title(s.name)} · ${km(s.distKm)}`} maxLines={1} truncate="END" style={{ fontSize: 12, color: p.soft, fontWeight: '600' }} />
      <FlexWidget style={{ flex: 1 }} />
      <TextWidget text={f3(s.price)} style={{ fontSize: 13, color: p.text, fontWeight: '800' }} />
    </FlexWidget>
  );
}

function Body({ snap, p }: { snap: WidgetSnapshot | null; p: Pal }) {
  const c = snap?.cheapest;
  return (
    <FlexWidget
      clickAction="OPEN_APP"
      accessibilityLabel="Obre PumpDown"
      style={{ height: 'match_parent', width: 'match_parent', backgroundColor: p.bg, borderRadius: 22, padding: 14, flexDirection: 'column' }}
    >
      <FlexWidget style={{ flexDirection: 'row', alignItems: 'center', width: 'match_parent' }}>
        <FlexWidget style={{ backgroundColor: p.accent, borderRadius: 9, width: 26, height: 26, alignItems: 'center', justifyContent: 'center' }}>
          <SvgWidget svg={pumpSvg(p.bg)} style={{ width: 16, height: 16 }} />
        </FlexWidget>
        <TextWidget text={`  ${snap?.fuelShort ?? 'PumpDown'}`} style={{ fontSize: 13, color: p.text, fontWeight: '800' }} />
        <FlexWidget style={{ flex: 1 }} />
        <TextWidget text={snap ? ago(snap.updatedAt) : ''} style={{ fontSize: 11, color: p.soft }} />
      </FlexWidget>

      {c ? (
        <FlexWidget style={{ flexDirection: 'row', alignItems: 'flex-end', width: 'match_parent', marginTop: 8 }}>
          <FlexWidget style={{ flex: 1, flexDirection: 'column' }}>
            <TextWidget text="LA MÉS BARATA A PROP" style={{ fontSize: 9.5, color: p.accent, fontWeight: '800', letterSpacing: 0.06 }} />
            <TextWidget text={title(c.name)} maxLines={1} truncate="END" style={{ fontSize: 15, color: p.text, fontWeight: '800', marginTop: 1 }} />
            <TextWidget
              text={`${km(c.distKm)}${snap?.avg ? ` · ${Math.round((snap.avg - c.price) * 1000) / 10} c/l < mitjana` : ''}`.replace('.', ',')}
              maxLines={1}
              style={{ fontSize: 11.5, color: p.soft }}
            />
          </FlexWidget>
          <TextWidget text={f3(c.price)} style={{ fontSize: 30, color: p.accent, fontWeight: '800' }} />
        </FlexWidget>
      ) : (
        <TextWidget text="Obre l'app per carregar els preus de la teva zona." style={{ fontSize: 13, color: p.soft, marginTop: 10 }} />
      )}

      {snap && snap.favs.length > 0 && (
        <FlexWidget style={{ flexDirection: 'column', width: 'match_parent', marginTop: 6, borderTopWidth: 1, borderTopColor: p.line, paddingTop: 2 }}>
          {snap.favs.map((s) => (
            <FavRow key={s.id} s={s} p={p} />
          ))}
        </FlexWidget>
      )}
    </FlexWidget>
  );
}

export function renderPumpWidget(snap: WidgetSnapshot | null): WidgetRepresentation {
  return { light: <Body snap={snap} p={LIGHT} />, dark: <Body snap={snap} p={DARK} /> };
}
