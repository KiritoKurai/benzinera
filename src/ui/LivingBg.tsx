import React, { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import type { Theme } from './theme';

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

  const c1 = theme.dark ? 'rgba(255,138,92,0.16)' : 'rgba(226,99,60,0.14)'; // terracota
  const c2 = theme.dark ? 'rgba(251,191,36,0.12)' : 'rgba(217,119,6,0.12)'; // ambre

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
  blob: { position: 'absolute', width: 260, height: 260, borderRadius: 130, opacity: 0.9 },
  blobSmall: { width: 200, height: 200, borderRadius: 100 },
});
