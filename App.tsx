import React, { useEffect, useRef, useState } from 'react';
import { View, Text, Pressable, StyleSheet, Platform, StatusBar as RNStatusBar } from 'react-native';
import { StatusBar } from 'expo-status-bar';

// RN SafeAreaView no fa res a Android: reservem la barra d'estat manualment.
const STATUS_INSET = Platform.OS === 'android' ? (RNStatusBar.currentHeight ?? 24) : 0;
import { useStore } from './src/state/store';
import { resolveTheme } from './src/ui/theme';
import { FadeInView } from './src/ui/motion';
import { MapScreen } from './src/ui/MapScreen';
import { ListScreen } from './src/ui/ListScreen';
import { RoutesScreen } from './src/ui/RoutesScreen';
import { SettingsScreen } from './src/ui/SettingsScreen';
import { useDeviceLocation } from './src/ui/useLocation';
import { LivingBg } from './src/ui/LivingBg';
import { BottomNav, type NavTab } from './src/ui/BottomNav';

type Tab = NavTab;

export default function App() {
  const [tab, setTab] = useState<Tab>('mapa');
  const settings = useStore((s) => s.settings);
  const hydrated = useStore((s) => s.hydrated);
  const seenPrivacy = settings.seenPrivacyNote;
  const theme = resolveTheme(settings);
  const loc = useDeviceLocation();

  useEffect(() => {
    useStore.getState().hydrate();
  }, []);

  const appliedApprox = useRef(false);
  useEffect(() => {
    if (loc.status !== 'ok') return;
    const cur = useStore.getState().location;
    // Aplica si no hi ha posició, o si la que hem aplicat era aproximada i ara arriba el fix precís.
    if (!cur || (appliedApprox.current && !loc.approximate)) {
      appliedApprox.current = !!loc.approximate;
      useStore.getState().setLocation(loc.loc, undefined, !!loc.approximate);
    }
  }, [loc]);

  if (!hydrated) return <View style={{ flex: 1, backgroundColor: theme.bg }} />;

  // Abans de qualsevol consulta externa (tiles del mapa, cerca, rutes): resum de privacitat.
  if (!seenPrivacy) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.bg, justifyContent: 'center', padding: 28, paddingTop: 28 + STATUS_INSET }}>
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
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg, paddingTop: STATUS_INSET }}>
      <StatusBar style={theme.dark ? 'light' : 'dark'} />
      <View style={{ flex: 1 }}>
        {settings.livingBg && tab !== 'mapa' && <LivingBg theme={theme} />}
        {tab === 'mapa' && <MapScreen theme={theme} onShowList={() => setTab('llista')} />}
        {tab === 'llista' && <FadeInView key="t-l" dy={14} duration={260} style={{ flex: 1 }}><ListScreen theme={theme} onShowMap={() => setTab('mapa')} /></FadeInView>}
        {tab === 'rutes' && <FadeInView key="t-r" dy={14} duration={260} style={{ flex: 1 }}><RoutesScreen theme={theme} onShowMap={() => setTab('mapa')} /></FadeInView>}
        {tab === 'ajustos' && <FadeInView key="t-a" dy={14} duration={260} style={{ flex: 1 }}><SettingsScreen theme={theme} /></FadeInView>}
      </View>
      <BottomNav tab={tab} onChange={setTab} theme={theme} />
    </View>
  );
}

