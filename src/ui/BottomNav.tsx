import React, { useEffect, useRef, useState } from 'react';
import { View, Text, Pressable, StyleSheet, Animated } from 'react-native';
import { elevation } from './components';
import { FadeInView } from './motion';
import { Svg, Path, Circle } from 'react-native-svg';
import type { Theme } from './theme';

export type NavTab = 'mapa' | 'llista' | 'rutes' | 'ajustos';

// Alçades de la barra flotant: el full del mapa i el contingut de les pantalles hi deixen espai.
export const NAV_CLEARANCE = 76;

function Icon({ id, color, soft }: { id: NavTab; color: string; soft: string }) {
  // Icones duotone: traç principal + detall en to suau (estil triat pel Gerard al Kakebo)
  if (id === 'mapa')
    return (
      <Svg width={21} height={21} viewBox="0 0 24 24" fill="none">
        <Path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2V6z" stroke={color} strokeWidth={1.8} strokeLinejoin="round" />
        <Path d="M9 4v14M15 6v14" stroke={color} strokeWidth={1.8} opacity={0.45} />
      </Svg>
    );
  if (id === 'llista')
    return (
      <Svg width={21} height={21} viewBox="0 0 24 24" fill="none">
        <Path d="M8 6h13M8 12h13M8 18h13" stroke={color} strokeWidth={1.8} strokeLinecap="round" />
        <Circle cx={4} cy={6} r={1.4} fill={soft} />
        <Circle cx={4} cy={12} r={1.4} fill={soft} />
        <Circle cx={4} cy={18} r={1.4} fill={soft} />
      </Svg>
    );
  if (id === 'rutes')
    return (
      <Svg width={21} height={21} viewBox="0 0 24 24" fill="none">
        <Path d="M6 19c0-6 12-6 12-12" stroke={color} strokeWidth={1.8} strokeLinecap="round" />
        <Circle cx={6} cy={19} r={2} stroke={soft} strokeWidth={1.8} />
        <Circle cx={18} cy={7} r={2} stroke={color} strokeWidth={1.8} />
      </Svg>
    );
  return (
    <Svg width={21} height={21} viewBox="0 0 24 24" fill="none">
      <Circle cx={12} cy={12} r={3} stroke={color} strokeWidth={1.8} />
      <Path
        d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M19.1 4.9L17 7M7 17l-2.1 2.1"
        stroke={soft}
        strokeWidth={1.6}
        strokeLinecap="round"
      />
    </Svg>
  );
}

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
            <Icon id={id} color={color} soft={on ? theme.accent : theme.textSoft} />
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
