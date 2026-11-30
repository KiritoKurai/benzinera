import React, { useState } from 'react';
import { View, Text, LayoutChangeEvent } from 'react-native';
import Svg, { Polyline, Circle as Dot, Line } from 'react-native-svg';
import type { Theme } from './theme';
import type { OfficialPoint } from '../data/ministerio';

const H = 110;
const PAD_L = 6;
const PAD_R = 6;
const PAD_T = 16;
const PAD_B = 18;

function fmt(n: number): string {
  return n.toFixed(3).replace('.', ',');
}

/** Gràfic de línies de l'històric oficial diari d'un preu (Ministeri, preu a les 23:59). */
export function PriceChart({ theme, points, fuelShort }: { theme: Theme; points: OfficialPoint[]; fuelShort: string }) {
  const [w, setW] = useState(0);
  const onLayout = (e: LayoutChangeEvent) => setW(Math.round(e.nativeEvent.layout.width));
  if (points.length < 2) return null;

  const prices = points.map((p) => p.price);
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  const span = max - min || 0.001;
  const first = points[0];
  const last = points[points.length - 1];
  const delta = last.price - first.price;

  const iw = Math.max(1, w - PAD_L - PAD_R);
  const ih = H - PAD_T - PAD_B;
  const xy = points.map((p, i) => {
    const x = PAD_L + (iw * i) / (points.length - 1);
    const y = PAD_T + ih * (1 - (p.price - min) / span);
    return { x, y, p };
  });
  const polyline = xy.map((q) => `${q.x.toFixed(1)},${q.y.toFixed(1)}`).join(' ');
  const minY = PAD_T + ih;
  const lastPt = xy[xy.length - 1];
  const up = delta > 0.0005;
  const flat = Math.abs(delta) <= 0.0005;
  const lineColor = flat ? theme.textSoft : up ? '#ef8a62' : theme.pillCheapBg;

  return (
    <View onLayout={onLayout}>
      {w > 0 && (
        <Svg width={w} height={H}>
          {/* línies guia mín/màx */}
          <Line x1={PAD_L} y1={minY} x2={w - PAD_R} y2={minY} stroke={theme.cardBorder} strokeWidth={1} strokeDasharray="3,4" />
          <Line x1={PAD_L} y1={PAD_T} x2={w - PAD_R} y2={PAD_T} stroke={theme.cardBorder} strokeWidth={1} strokeDasharray="3,4" />
          <Polyline points={polyline} fill="none" stroke={lineColor} strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" />
          {xy.map((q, i) => (
            <Dot key={i} cx={q.x} cy={q.y} r={i === xy.length - 1 ? 4.5 : 2.6} fill={i === xy.length - 1 ? lineColor : theme.card} stroke={lineColor} strokeWidth={1.6} />
          ))}
        </Svg>
      )}
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: -12 }}>
        <Text style={{ color: theme.textSoft, fontSize: 10 }}>{first.label}</Text>
        <Text style={{ color: theme.textSoft, fontSize: 10 }}>{last.label}</Text>
      </View>
      <Text style={{ color: theme.text, fontSize: 12, fontWeight: '700', marginTop: 6 }}>
        {fuelShort}: {fmt(first.price)} € → {fmt(last.price)} €
        {flat ? ' (sense canvi)' : ` (${up ? '+' : ''}${fmt(delta)} €)`}
      </Text>
      <Text style={{ color: theme.textSoft, fontSize: 10, marginTop: 2 }}>
        Mín {fmt(min)} · màx {fmt(max)} €/l · preu oficial a les 23:59 de cada dia (Ministeri)
      </Text>
    </View>
  );
}
