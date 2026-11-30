import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, View, Text, Pressable, StyleSheet, type StyleProp, type ViewStyle, type TextStyle } from 'react-native';
import type { Theme } from './theme';

/** Ombra suau i consistent per a elements flotants. */
export function elevation(theme: Theme, level: 1 | 2 | 3 = 1): ViewStyle {
  const k = theme.dark ? 1 : 0.55;
  return {
    shadowColor: theme.shadow,
    shadowOpacity: [0, 0.18, 0.26, 0.34][level] * k,
    shadowRadius: [0, 6, 12, 20][level],
    shadowOffset: { width: 0, height: [0, 2, 4, 8][level] },
    elevation: [0, 3, 8, 14][level],
  };
}

/** Xip: canvia de color amb una transició suau i fa un petit rebot en prémer. */
export function Chip({ theme, label, on, onPress, compact }: { theme: Theme; label: string; on: boolean; onPress: () => void; compact?: boolean }) {
  const t = useRef(new Animated.Value(on ? 1 : 0)).current;
  const press = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    Animated.timing(t, { toValue: on ? 1 : 0, duration: 200, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
  }, [on, t]);
  const bg = t.interpolate({ inputRange: [0, 1], outputRange: [theme.chip, theme.chipOn] });
  const border = t.interpolate({ inputRange: [0, 1], outputRange: [theme.cardBorder, theme.chipOn] });
  const color = t.interpolate({ inputRange: [0, 1], outputRange: [theme.text, theme.chipOnText] });
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      hitSlop={{ top: 6, bottom: 6 }}
      onPressIn={() => Animated.spring(press, { toValue: 0.93, useNativeDriver: true, speed: 50, bounciness: 0 }).start()}
      onPressOut={() => Animated.spring(press, { toValue: 1, useNativeDriver: true, speed: 18, bounciness: 12 }).start()}
      style={{ marginRight: 7 }}
    >
      <Animated.View style={{ transform: [{ scale: press }] }}>
        <Animated.View style={[styles.chip, compact && styles.chipCompact, { backgroundColor: bg, borderColor: border }]}>
          <Animated.Text style={[styles.chipText, { color, fontWeight: on ? '700' : '600' }]}>{label}</Animated.Text>
        </Animated.View>
      </Animated.View>
    </Pressable>
  );
}

/** Interruptor amb el botó que llisca amb molla. */
export function Toggle({ theme, value, onChange, label }: { theme: Theme; value: boolean; onChange: (v: boolean) => void; label: string }) {
  const t = useRef(new Animated.Value(value ? 1 : 0)).current;
  useEffect(() => {
    Animated.spring(t, { toValue: value ? 1 : 0, useNativeDriver: false, speed: 16, bounciness: 7 }).start();
  }, [value, t]);
  return (
    <Pressable onPress={() => onChange(!value)} accessibilityRole="switch" accessibilityState={{ checked: value }} accessibilityLabel={label} hitSlop={8}>
      <Animated.View
        style={[
          styles.toggle,
          { backgroundColor: t.interpolate({ inputRange: [0, 1], outputRange: [theme.dark ? '#26324a' : '#e4d9c8', theme.accent] }) },
        ]}
      >
        <Animated.View
          style={[
            styles.knob,
            elevation(theme, 1),
            { transform: [{ translateX: t.interpolate({ inputRange: [0, 1], outputRange: [0, 20] }) }, { scale: t.interpolate({ inputRange: [0, 0.5, 1], outputRange: [1, 0.88, 1] }) }] },
          ]}
        />
      </Animated.View>
    </Pressable>
  );
}

/** Botó amb rebot. `kind`: primary (ple), secondary (vora d'accent) o ghost (vora neutra). */
export function Button({
  theme,
  label,
  onPress,
  kind = 'primary',
  disabled,
  busy,
  style,
  icon,
  small,
}: {
  theme: Theme;
  label: string;
  onPress?: () => void;
  kind?: 'primary' | 'secondary' | 'ghost';
  disabled?: boolean;
  busy?: boolean;
  style?: StyleProp<ViewStyle>;
  icon?: string;
  small?: boolean;
}) {
  const s = useRef(new Animated.Value(1)).current;
  const bg = kind === 'primary' ? theme.accent : kind === 'secondary' ? theme.accentSoft : 'transparent';
  const border = kind === 'primary' ? theme.accent : kind === 'secondary' ? theme.accentLine : theme.cardBorder;
  const color = kind === 'primary' ? theme.accentOn : kind === 'secondary' ? theme.accent : theme.text;
  const off = disabled || busy;
  return (
    <Pressable
      disabled={off}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!off, busy: !!busy }}
      onPressIn={() => Animated.spring(s, { toValue: 0.96, useNativeDriver: true, speed: 50, bounciness: 0 }).start()}
      onPressOut={() => Animated.spring(s, { toValue: 1, useNativeDriver: true, speed: 20, bounciness: 10 }).start()}
      style={style}
    >
      <Animated.View
        style={[
          small ? styles.btnSmall : styles.btn,
          { backgroundColor: bg, borderColor: border, opacity: disabled ? 0.4 : 1, transform: [{ scale: s }] },
          kind === 'primary' && !disabled && elevation(theme, 1),
        ]}
      >
        {busy ? <Dots color={color} /> : <Text style={{ color, fontWeight: '800', fontSize: small ? 12.5 : 14 }}>{icon ? `${icon}  ${label}` : label}</Text>}
      </Animated.View>
    </Pressable>
  );
}

/** Tres punts que respiren (indicador de càrrega discret dins de botons). */
export function Dots({ color }: { color: string }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.timing(v, { toValue: 1, duration: 900, easing: Easing.linear, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [v]);
  return (
    <View style={{ flexDirection: 'row', gap: 5, paddingVertical: 4 }}>
      {[0, 1, 2].map((i) => (
        <Animated.View
          key={i}
          style={{
            width: 6,
            height: 6,
            borderRadius: 3,
            backgroundColor: color,
            opacity: v.interpolate({ inputRange: [0, (i + 0.5) / 3.5, (i + 1.5) / 3.5, 1], outputRange: [0.3, 1, 0.3, 0.3], extrapolate: 'clamp' }),
          }}
        />
      ))}
    </View>
  );
}

/** Títol de secció amb text secundari opcional. */
export function Section({ theme, title, sub, right }: { theme: Theme; title: string; sub?: string; right?: React.ReactNode }) {
  return (
    <View style={{ marginTop: 26, marginBottom: 4 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Text style={{ color: theme.text, fontSize: 16, fontWeight: '800', flex: 1, letterSpacing: -0.2 }}>{title}</Text>
        {right}
      </View>
      {sub ? <Text style={{ color: theme.textSoft, fontSize: 12.5, lineHeight: 18, marginTop: 3 }}>{sub}</Text> : null}
    </View>
  );
}

/** Número que s'anima fins al valor nou (preus): suau i sense salts bruscos. */
export function AnimatedNumber({ value, format, style }: { value: number; format: (n: number) => string; style?: StyleProp<TextStyle> }) {
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    const a = from.current;
    const b = value;
    if (a === b) return;
    const start = Date.now();
    const dur = 520;
    let raf = 0;
    const tick = () => {
      const p = Math.min(1, (Date.now() - start) / dur);
      const e = 1 - Math.pow(1 - p, 3);
      const v = a + (b - a) * e;
      setShown(v);
      from.current = v;
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return <Text style={style}>{format(shown)}</Text>;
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

/** Files esquelet amb una llum que passa (shimmer) mentre baixen dades. */
export function SkeletonRows({ theme, n = 3 }: { theme: Theme; n?: number }) {
  const x = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.timing(x, { toValue: 1, duration: 1250, easing: Easing.inOut(Easing.quad), useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [x]);
  const base = theme.dark ? 'rgba(148,170,204,0.08)' : '#efe7da';
  const shine = theme.dark ? 'rgba(148,170,204,0.10)' : 'rgba(255,255,255,0.65)';
  return (
    <View>
      {Array.from({ length: n }).map((_, i) => (
        <View key={i} style={{ height: 62, borderRadius: 16, marginTop: 8, backgroundColor: base, overflow: 'hidden', padding: 12, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ flex: 1, gap: 7 }}>
            <View style={{ height: 11, width: `${62 - i * 7}%`, borderRadius: 6, backgroundColor: shine }} />
            <View style={{ height: 9, width: `${42 + i * 5}%`, borderRadius: 5, backgroundColor: shine, opacity: 0.7 }} />
          </View>
          <View style={{ height: 16, width: 58, borderRadius: 8, backgroundColor: shine }} />
          <Animated.View
            pointerEvents="none"
            style={{
              position: 'absolute',
              top: 0,
              bottom: 0,
              width: 120,
              backgroundColor: shine,
              opacity: 0.55,
              transform: [{ translateX: x.interpolate({ inputRange: [0, 1], outputRange: [-140, 460] }) }, { skewX: '-18deg' }],
            }}
          />
        </View>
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

const styles = StyleSheet.create({
  chip: { paddingHorizontal: 13, paddingVertical: 7, borderRadius: 999, borderWidth: 1 },
  chipCompact: { paddingHorizontal: 11, paddingVertical: 5 },
  chipText: { fontSize: 12.5 },
  toggle: { width: 48, height: 28, borderRadius: 14, padding: 3, justifyContent: 'center' },
  knob: { width: 22, height: 22, borderRadius: 11, backgroundColor: '#fff' },
  btn: { borderRadius: 14, paddingVertical: 13, paddingHorizontal: 18, alignItems: 'center', justifyContent: 'center', borderWidth: 1, minHeight: 48 },
  btnSmall: { borderRadius: 11, paddingVertical: 8, paddingHorizontal: 13, alignItems: 'center', justifyContent: 'center', borderWidth: 1, minHeight: 36 },
});
