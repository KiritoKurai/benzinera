import React, { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { alpha, type Theme } from './theme';

/**
 * Fons viu: dues llums càlides que floten suaument darrere el contingut.
 * To Kakebo "Fluid" adaptat a la paleta càlida aprovada (terracota/ambre).
 * S'activa des d'Ajustos > Aparença > Fons viu.
 */
export function LivingBg({ theme }: { theme: Theme }) {
  const a = useRef(new Animated.Value(0)).current;
  const b = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const mk = (v: Animated.Value, dur: number) =>
      Animated.loop(
        Animated.sequence([
          Animated.timing(v, { toValue: 1, duration: dur, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
          Animated.timing(v, { toValue: 0, duration: dur, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        ]),
      );
    const la = mk(a, 9000);
    const lb = mk(b, 13000);
    la.start();
    lb.start();
    return () => {
      la.stop();
      lb.stop();
    };
  }, [a, b]);

  // Tints de l'accent del tema (abans terracota fix, que en fosc quedava marró i brut)
  const c1 = alpha(theme.accent, theme.dark ? 0.09 : 0.1);
  const c2 = alpha(theme.dark ? '#60a5fa' : '#f59e0b', theme.dark ? 0.08 : 0.09);

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Animated.View
        style={[
          styles.blob,
          {
            backgroundColor: c1,
            top: -60,
            left: -40,
            transform: [
              { translateX: a.interpolate({ inputRange: [0, 1], outputRange: [0, 70] }) },
              { translateY: a.interpolate({ inputRange: [0, 1], outputRange: [0, 110] }) },
            ],
          },
        ]}
      />
      <Animated.View
        style={[
          styles.blob,
          styles.blobSmall,
          {
            backgroundColor: c2,
            bottom: 40,
            right: -50,
            transform: [
              { translateX: b.interpolate({ inputRange: [0, 1], outputRange: [0, -80] }) },
              { translateY: b.interpolate({ inputRange: [0, 1], outputRange: [0, -90] }) },
            ],
          },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  blob: { position: 'absolute', width: 340, height: 340, borderRadius: 170 },
  blobSmall: { width: 260, height: 260, borderRadius: 130 },
});
