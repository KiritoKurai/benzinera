import React, { useEffect, useState } from 'react';
import { View, Text, Pressable, StyleSheet, SafeAreaView } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useStore } from './src/state/store';
import { THEMES } from './src/ui/theme';
import { MapScreen } from './src/ui/MapScreen';
import { RoutesScreen } from './src/ui/RoutesScreen';
import { SettingsScreen } from './src/ui/SettingsScreen';
import { useDeviceLocation } from './src/ui/useLocation';

type Tab = 'mapa' | 'rutes' | 'ajustos';

export default function App() {
  const [tab, setTab] = useState<Tab>('mapa');
  const themeId = useStore((s) => s.settings.themeId);
  const hydrated = useStore((s) => s.hydrated);
  const theme = THEMES[themeId];
  const loc = useDeviceLocation();

  useEffect(() => {
    useStore.getState().hydrate();
  }, []);

  useEffect(() => {
    if (loc.status === 'ok' && !useStore.getState().location) {
      useStore.getState().setLocation(loc.loc);
    }
  }, [loc]);

  if (!hydrated) return <View style={{ flex: 1, backgroundColor: theme.bg }} />;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.bg }}>
      <StatusBar style={theme.dark ? 'light' : 'dark'} />
      <View style={{ flex: 1 }}>
        {tab === 'mapa' && <MapScreen theme={theme} />}
        {tab === 'rutes' && <RoutesScreen theme={theme} />}
        {tab === 'ajustos' && <SettingsScreen theme={theme} />}
      </View>
      <View style={[styles.tabbar, { backgroundColor: theme.dark ? '#0d1f31' : theme.card, borderColor: theme.cardBorder }]}>
        {(
          [
            ['mapa', 'Mapa'],
            ['rutes', 'Rutes'],
            ['ajustos', 'Ajustos'],
          ] as [Tab, string][]
        ).map(([id, label]) => (
          <Pressable key={id} style={styles.tab} onPress={() => setTab(id)}>
            <Text style={{ color: tab === id ? theme.accent : theme.textSoft, fontWeight: tab === id ? '800' : '600', fontSize: 13 }}>
              {label}
            </Text>
          </Pressable>
        ))}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  tabbar: { flexDirection: 'row', borderTopWidth: 1, paddingBottom: 6 },
  tab: { flex: 1, alignItems: 'center', paddingVertical: 12 },
});
