import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Pressable, type ViewStyle, type StyleProp } from 'react-native';

/** Entrada suau: fade + pujada, amb retard opcional per fer escalonament. */
export function FadeInView({ children, delay = 0, dy = 10, duration = 320, style }: { children: React.ReactNode; delay?: number; dy?: number; duration?: number; style?: StyleProp<ViewStyle> }) {
  const t = useRef(new Animated.Value(duration <= 0 ? 1 : 0)).current;
  useEffect(() => {
    if (duration <= 0) {
      t.setValue(1);
      return;
    }
    Animated.timing(t, { toValue: 1, duration, delay, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [t, delay, duration]);
  return (
    <Animated.View
      style={[
        style,
        {
          opacity: t,
          transform: [{ translateY: t.interpolate({ inputRange: [0, 1], outputRange: [dy, 0] }) }],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}

/** Botó amb rebot de mida en prémer (feedback físic notable). */
export function PressScale({ children, onPress, style, scaleTo = 0.94, hitSlop }: { children: React.ReactNode; onPress?: () => void; style?: StyleProp<ViewStyle>; scaleTo?: number; hitSlop?: number }) {
  const s = useRef(new Animated.Value(1)).current;
  return (
    <Pressable
      hitSlop={hitSlop}
      style={style as object}
      onPressIn={() => Animated.spring(s, { toValue: scaleTo, useNativeDriver: true, speed: 40, bounciness: 6 }).start()}
      onPressOut={() => Animated.spring(s, { toValue: 1, useNativeDriver: true, speed: 24, bounciness: 10 }).start()}
      onPress={onPress}
    >
      <Animated.View style={[{ transform: [{ scale: s }], alignItems: 'center' }]}>{children}</Animated.View>
    </Pressable>
  );
}

/** Puls infinit (escala + opacitat) per a moments celebratoris o d'atenció. */
export function Pulse({ children, style, min = 1, max = 1.12, period = 900 }: { children: React.ReactNode; style?: StyleProp<ViewStyle>; min?: number; max?: number; period?: number }) {
  const s = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(s, { toValue: 1, duration: period / 2, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(s, { toValue: 0, duration: period / 2, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [s, period]);
  return (
    <Animated.View
      style={[
        style,
        {
          transform: [{ scale: s.interpolate({ inputRange: [0, 1], outputRange: [min, max] }) }],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}

/** Pop d'una sola vegada (p. ex. marcar favorit). Reexecuta quan canvia `trigger`. */
export function Pop({ children, trigger, style }: { children: React.ReactNode; trigger: unknown; style?: StyleProp<ViewStyle> }) {
  const s = useRef(new Animated.Value(1)).current;
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    s.setValue(0.6);
    Animated.spring(s, { toValue: 1, useNativeDriver: true, speed: 18, bounciness: 14 }).start();
  }, [trigger, s]);
  return <Animated.View style={[style, { transform: [{ scale: s }] }]}>{children}</Animated.View>;
}
