import React, { useEffect, useRef, useState } from 'react';
import { View, Text, Pressable, StyleSheet, Animated } from 'react-native';
import { elevation } from './components';
import { FadeInView } from './motion';
import { Icon as Glyph, type IconName } from './icons';
import type { Theme } from './theme';

export type NavTab = 'mapa' | 'llista' | 'rutes' | 'ajustos';

// Alçades de la barra flotant: el full del mapa i el contingut de les pantalles hi deixen espai.
export const NAV_CLEARANCE = 76;

const TAB_ICON: Record<NavTab, IconName> = { mapa: 'map', llista: 'list', rutes: 'route', ajustos: 'sliders' };

const TABS: [NavTab, string][] = [
  ['mapa', 'Mapa'],
  ['llista', 'Llista'],
  ['rutes', 'Rutes'],
  ['ajustos', 'Ajustos'],
];

export function BottomNav({ tab, onChange, theme }: { tab: NavTab; onChange: (t: NavTab) => void; theme: Theme }) {
  // Indicador que llisca d'una pestanya a l'altra amb molla (mides reals de cada pestanya).
  const [layouts, setLayouts] = useState<Record<string, { x: number; w: number }>>({});
  const x = useRef(new Animated.Value(0)).current;
  const w = useRef(new Animated.Value(0)).current;
  const ready = useRef(false);
  useEffect(() => {
    const l = layouts[tab];
    if (!l) return;
    if (!ready.current) {
      x.setValue(l.x);
      w.setValue(l.w);
      ready.current = true;
      return;
    }
    Animated.parallel([
      Animated.spring(x, { toValue: l.x, useNativeDriver: false, speed: 16, bounciness: 6 }),
      Animated.spring(w, { toValue: l.w, useNativeDriver: false, speed: 16, bounciness: 6 }),
    ]).start();
  }, [tab, layouts, x, w]);

  return (
    <View
      style={[
        styles.bar,
        elevation(theme, 3),
        // A Android l'elevació mana sobre el zIndex: ha de ser més alta que la capa de pestanyes (50)
        // i que els fulls, si no la barra desapareix a la Llista.
        { elevation: 80 },
        {
          backgroundColor: theme.dark ? 'rgba(15,23,38,0.97)' : 'rgba(255,255,255,0.97)',
          borderColor: theme.cardBorder,
        },
      ]}
    >
      {layouts[tab] && (
        <Animated.View pointerEvents="none" style={[styles.indicator, { left: x, width: w, backgroundColor: theme.accentSoft, borderColor: theme.accentLine }]} />
      )}
      {TABS.map(([id, label]) => {
        const on = tab === id;
        const color = on ? theme.accent : theme.textSoft;
        return (
          <Pressable
            key={id}
            accessibilityLabel={label}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            hitSlop={{ top: 8, bottom: 8 }}
            onLayout={(e) => {
              const { x: lx, width } = e.nativeEvent.layout;
              setLayouts((cur) => (cur[id]?.x === lx && cur[id]?.w === width ? cur : { ...cur, [id]: { x: lx, w: width } }));
            }}
            onPress={() => onChange(id)}
            style={({ pressed }) => [styles.tab, { opacity: pressed ? 0.7 : 1, transform: [{ scale: pressed ? 0.94 : 1 }] }]}
          >
            <Glyph name={TAB_ICON[id]} size={21} color={color} />
            {on && (
              <FadeInView dy={0} duration={200}>
                <Text style={{ color, fontSize: 12, fontWeight: '800' }}>{label}</Text>
              </FadeInView>
            )}
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: 12,
    height: 56,
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingHorizontal: 6,
    zIndex: 60,
  },
  indicator: { position: 'absolute', top: 7, bottom: 7, borderRadius: 999, borderWidth: 1 },
  tab: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    minWidth: 52,
    height: 42,
    paddingHorizontal: 14,
    borderRadius: 999,
  },
});
