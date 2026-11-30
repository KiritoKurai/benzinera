import React, { useEffect, useRef } from 'react';
import { Animated, Easing } from 'react-native';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import type { Theme } from './theme';
import type { StationWithDist } from '../data/analysis';

export function Chip({ theme, label, on, onPress }: { theme: Theme; label: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      hitSlop={{ top: 6, bottom: 6 }}
      style={({ pressed }) => [
        styles.chip,
        {
          backgroundColor: on ? theme.chipOn : theme.chip,
          borderColor: on ? theme.chipOn : theme.cardBorder,
          opacity: pressed ? 0.75 : 1,
          transform: [{ scale: pressed ? 0.95 : 1 }],
        },
      ]}
    >
      <Text style={[styles.chipText, { color: on ? (theme.dark ? '#04222e' : '#fbe9d0') : theme.text }]}>{label}</Text>
    </Pressable>
  );
}

export function StationCard({ theme, s, saving }: { theme: Theme; s: StationWithDist; saving: number | null }) {
  return (
    <View style={[styles.card, { backgroundColor: theme.dark ? 'rgba(56,189,248,0.10)' : '#fdf1e3', borderColor: theme.cardBorder }]}>
      <Text style={[styles.price, { color: theme.accent }]}>{s.price.toFixed(3).replace('.', ',')} €</Text>
      <View style={{ flex: 1 }}>
        <Text style={[styles.name, { color: theme.text }]} numberOfLines={1}>
          {titleCase(s.rotulo)} · {titleCase(s.municipio)}
        </Text>
        <Text style={[styles.detail, { color: theme.textSoft }]} numberOfLines={2}>
          {s.distKm.toFixed(1).replace('.', ',')} km · {s.horario || 'horari no disponible'}
          {saving !== null && saving > 0.001 ? ` · estalvies ${saving.toFixed(2).replace('.', ',')} €/l vs. la mitjana del voltant` : ''}
        </Text>
      </View>
    </View>
  );
}

const SMALL_WORDS = new Set(['de', 'del', 'la', 'el', 'les', 'los', 'las', 'els', 'i', 'y', 'en', 'a', 'al', 'dels']);
const cap = (w: string) => w.charAt(0).toUpperCase() + w.slice(1);

/** Majúscula inicial per paraula; articles i preposicions (de, del, la...) en minúscula, excepte la primera. */
export function titleCase(s: string): string {
  // «Hospitalet de Llobregat (L')» (format del Ministeri) -> «L'Hospitalet de Llobregat»
  const art = s.trim().match(/^(.*\S)\s*\((l'|el|la|les|els|los|las)\)$/i);
  const base = art ? (art[2].endsWith("'") ? art[2] + art[1] : `${art[2]} ${art[1]}`) : s;
  return base
    .toLowerCase()
    .split(' ')
    .map((w, i) => {
      if (w === '') return w;
      if (i > 0 && SMALL_WORDS.has(w)) return w;
      // d'Aro, l'Hospitalet: article apostrofat en minúscula i el nom en majúscula
      const m = w.match(/^([dl]')(.+)$/);
      if (m) return i === 0 ? cap(m[1]) + cap(m[2]) : m[1] + cap(m[2]);
      return cap(w);
    })
    .join(' ');
}

const styles = StyleSheet.create({
  chip: { paddingHorizontal: 11, paddingVertical: 6, borderRadius: 16, borderWidth: 1, marginRight: 6 },
  chipText: { fontSize: 12.5, fontWeight: '600' },
  card: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 14, padding: 12, borderWidth: 1, marginTop: 8 },
  price: { fontSize: 21, fontWeight: '800' },
  name: { fontSize: 13.5, fontWeight: '700' },
  detail: { fontSize: 11, marginTop: 2 },
});

/** Filera esquelet amb respiració d'opacitat mentre baixen dades. */
export function SkeletonRows({ theme, n = 3 }: { theme: Theme; n?: number }) {
  const o = useRef(new Animated.Value(0.35)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(o, { toValue: 0.8, duration: 650, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(o, { toValue: 0.35, duration: 650, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [o]);
  return (
    <View>
      {Array.from({ length: n }).map((_, i) => (
        <Animated.View
          key={i}
          style={{
            opacity: o,
            height: 54,
            borderRadius: 14,
            marginTop: 8,
            backgroundColor: theme.dark ? 'rgba(125,211,252,0.10)' : '#f3e7d3',
          }}
        />
      ))}
    </View>
  );
}

/** Adreça neta: sense comes dobles, sense «Calle C/» redundant, amb majúscules per paraula. */
export function fmtAddress(raw: string): string {
  const a = (raw || '')
    .replace(/\s+/g, ' ')
    .replace(/\s*,(\s*,)+/g, ',')
    .replace(/\s+,/g, ',')
    .replace(/,\s*$/, '')
    .replace(/^(calle|carrer|avenida|avinguda|plaza|plaça|paseo|passeig|carretera)\s+(c\/|cl\.?|av\/|avda\.?|pl\/|ctra\.?)\s+/i, '$1 ')
    .replace(/^(c\/|cl\.?)\s+/i, 'Calle ')
    .replace(/,(\S)/g, ', $1')
    .trim();
  return titleCase(a);
}
