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
  const seenPrivacy = useStore((s) => s.settings.seenPrivacyNote);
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

  // Abans de qualsevol consulta externa (tiles del mapa, cerca, rutes): resum de privacitat.
  if (!seenPrivacy) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: theme.bg, justifyContent: 'center', padding: 28 }}>
        <StatusBar style={theme.dark ? 'light' : 'dark'} />
        <Text style={{ color: theme.text, fontSize: 24, fontWeight: '800' }}>Benzinera</Text>
        <Text style={{ color: theme.textSoft, fontSize: 13.5, lineHeight: 21, marginTop: 14 }}>
          Troba la gasolinera més barata a prop teu amb preus oficials del Ministeri, actualitzats al llarg del dia.{'\n\n'}
          Abans de començar, què passa amb les teves dades:{'\n\n'}
          · La teva ubicació i les teves rutes es guarden només al mòbil.{'\n'}
          · Per als preus, l'app baixa una província sencera i filtra localment: el servidor de preus no rep la teva posició.{'\n'}
          · El mapa carrega imatges de la zona que miris (OpenFreeMap/OpenStreetMap).{'\n'}
          · Si cerques una adreça o crees una ruta, aquella consulta va al servei de cerca (Nominatim) o de rutes (OSRM).{'\n\n'}
          Res de comptes, res d'analytics, res de backend propi.
        </Text>
        <Pressable
          style={{ backgroundColor: theme.chipOn, borderRadius: 14, paddingVertical: 14, alignItems: 'center', marginTop: 22 }}
          onPress={() => useStore.getState().dismissPrivacyNote()}
        >
          <Text style={{ color: theme.dark ? '#04222e' : '#fbe9d0', fontWeight: '800', fontSize: 15 }}>Comença</Text>
        </Pressable>
      </SafeAreaView>
    );
  }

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
