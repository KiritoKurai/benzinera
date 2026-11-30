import React from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { Svg, Path, Circle } from 'react-native-svg';
import type { Theme } from './theme';

export type NavTab = 'mapa' | 'llista' | 'rutes' | 'ajustos';

// Alçades de la barra flotant: el full del mapa i el contingut de les pantalles hi deixen espai.
export const NAV_CLEARANCE = 68;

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
  return (
    <View
      style={[
        styles.bar,
        {
          backgroundColor: theme.dark ? 'rgba(11,26,43,0.94)' : theme.card,
          borderColor: theme.cardBorder,
        },
      ]}
    >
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
            onPress={() => onChange(id)}
            style={({ pressed }) => [
              styles.tab,
              on && { backgroundColor: theme.dark ? 'rgba(56,189,248,0.16)' : 'rgba(201,79,43,0.12)' },
              { opacity: pressed ? 0.7 : 1, transform: [{ scale: pressed ? 0.94 : 1 }] },
            ]}
          >
            <Icon id={id} color={color} soft={theme.textSoft} />
            <Text style={{ color, fontSize: 11, fontWeight: on ? '800' : '600' }}>{label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    position: 'absolute',
    left: 14,
    right: 14,
    bottom: 10,
    height: 50,
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    zIndex: 60,
    elevation: 60,
    shadowColor: '#000',
    shadowOpacity: 0.3,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
  },
  tab: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: 999,
  },
});
