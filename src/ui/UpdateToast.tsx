import React, { useEffect, useRef, useState } from 'react';
import { Animated, Pressable, Text, View, Platform, AppState, Easing } from 'react-native';
import { Icon } from './icons';
import { elevation } from './components';
import type { Theme } from './theme';

/**
 * Busca actualitzacions OTA en obrir l'app i en tornar-hi. Si n'hi ha, la baixa en segon pla
 * i mostra un avís per reiniciar quan vulguis (si no, s'aplica sola a la propera obertura).
 */
export function UpdateToast({ theme, bottom }: { theme: Theme; bottom: number }) {
  const [ready, setReady] = useState(false);
  const t = useRef(new Animated.Value(0)).current;
  const checking = useRef(false);

  useEffect(() => {
    if (Platform.OS === 'web' || __DEV__) return;
    const check = async () => {
      if (checking.current) return;
      checking.current = true;
      try {
        const Updates = await import('expo-updates');
        if (!Updates.isEnabled) return;
        const r = await Updates.checkForUpdateAsync();
        if (r.isAvailable) {
          await Updates.fetchUpdateAsync();
          setReady(true);
        }
      } catch {
        // sense xarxa o servei caigut: es tornarà a provar en tornar a l'app
      } finally {
        checking.current = false;
      }
    };
    void check();
    const sub = AppState.addEventListener('change', (st) => st === 'active' && void check());
    return () => sub.remove();
  }, []);

  useEffect(() => {
    if (ready) Animated.spring(t, { toValue: 1, useNativeDriver: true, speed: 12, bounciness: 6 }).start();
  }, [ready, t]);

  if (!ready) return null;
  const dismiss = () =>
    Animated.timing(t, { toValue: 0, duration: 180, easing: Easing.in(Easing.cubic), useNativeDriver: true }).start(() => setReady(false));
  return (
    <Animated.View
      style={{
        position: 'absolute',
        left: 16,
        right: 16,
        bottom,
        zIndex: 90,
        elevation: 90,
        opacity: t,
        transform: [{ translateY: t.interpolate({ inputRange: [0, 1], outputRange: [30, 0] }) }],
      }}
    >
      <View style={[{ flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 18, borderWidth: 1, padding: 12, backgroundColor: theme.card, borderColor: theme.accentLine }, elevation(theme, 3)]}>
        <Icon name="refresh" size={20} color={theme.accent} />
        <Text style={{ color: theme.text, fontSize: 13.5, fontWeight: '700', flex: 1 }}>Hi ha una versió nova de l'app</Text>
        <Pressable
          onPress={async () => {
            const Updates = await import('expo-updates');
            await Updates.reloadAsync().catch(() => {});
          }}
          style={({ pressed }) => ({ backgroundColor: theme.accent, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 7, opacity: pressed ? 0.8 : 1 })}
        >
          <Text style={{ color: theme.accentOn, fontWeight: '800', fontSize: 12.5 }}>Actualitza</Text>
        </Pressable>
        <Pressable onPress={dismiss} hitSlop={10} accessibilityLabel="Més tard">
          <Icon name="close" size={16} color={theme.textSoft} />
        </Pressable>
      </View>
    </Animated.View>
  );
}
