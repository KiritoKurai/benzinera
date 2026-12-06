import React, { useEffect, useRef, useState } from 'react';
import { View, Text, Pressable, Platform, StatusBar as RNStatusBar, AppState, Animated, Easing, StyleSheet } from 'react-native';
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
import { BottomNav, NAV_CLEARANCE, type NavTab } from './src/ui/BottomNav';
import { UpdateToast } from './src/ui/UpdateToast';
import { useBackLayer } from './src/ui/useBackLayer';

type Tab = NavTab;
type OverlayTab = Exclude<Tab, 'mapa'>;

const AUTO_REFRESH_MS = 15 * 60 * 1000;

export default function App() {
  const [tab, setTab] = useState<Tab>('mapa');
  const settings = useStore((s) => s.settings);
  const hydrated = useStore((s) => s.hydrated);
  const seenPrivacy = settings.seenPrivacyNote;
  // Rellotge de minut: el tema automàtic canvia a l'hora encara que l'app estigui oberta.
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    if (!settings.themeAuto) return;
    const id = setInterval(() => setNow(new Date()), 60 * 1000);
    return () => clearInterval(id);
  }, [settings.themeAuto]);
  const theme = resolveTheme(settings, now);
  const loc = useDeviceLocation();

  useEffect(() => {
    useStore.getState().hydrate();
  }, []);

  // Preus frescos sense haver de fer res: en tornar a l'app i cada 15 min mentre és oberta.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (st) => {
      if (st === 'active') {
        setNow(new Date());
        useStore.getState().refresh();
      }
    });
    const id = setInterval(() => {
      if (AppState.currentState === 'active') useStore.getState().refresh();
    }, AUTO_REFRESH_MS);
    return () => {
      sub.remove();
      clearInterval(id);
    };
  }, []);

  const appliedApprox = useRef<{ lat: number; lon: number } | null>(null);
  useEffect(() => {
    if (loc.status !== 'ok') return;
    const cur = useStore.getState().location;
    // Aplica si no hi ha posició, o si la que hem aplicat era aproximada i ara arriba el fix precís
    // (però mai si mentrestant l'usuari ha cercat un altre lloc: no li trepitgem la cerca).
    const stillApprox = !!appliedApprox.current && !!cur && cur.lat === appliedApprox.current.lat && cur.lon === appliedApprox.current.lon;
    if (!cur || (stillApprox && !loc.approximate)) {
      appliedApprox.current = loc.approximate ? loc.loc : null;
      useStore.getState().setLocation(loc.loc, undefined, !!loc.approximate);
    }
  }, [loc]);

  // Enrere (Android) des d'una altra pestanya: torna al mapa abans de sortir de l'app.
  useBackLayer(tab !== 'mapa', () => setTab('mapa'));

  // Les pestanyes s'obren SOBRE el mapa, que es queda muntat: tornar-hi és instantani i conserva
  // el zoom, la fitxa oberta i el trajecte. La capa fa fade in/out en canviar de pestanya.
  const [overlayTab, setOverlayTab] = useState<OverlayTab | null>(null);
  const overlayOpacity = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (tab !== 'mapa') {
      setOverlayTab(tab);
      Animated.timing(overlayOpacity, { toValue: 1, duration: 180, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
    } else {
      Animated.timing(overlayOpacity, { toValue: 0, duration: 160, easing: Easing.in(Easing.cubic), useNativeDriver: true }).start(({ finished }) => {
        if (finished) setOverlayTab(null);
      });
    }
  }, [tab, overlayOpacity]);

  if (!hydrated) return <View style={{ flex: 1, backgroundColor: theme.bg }} />;

  // Abans de qualsevol consulta externa (tiles del mapa, cerca, rutes): resum de privacitat.
  if (!seenPrivacy) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.bg, justifyContent: 'center', padding: 28, paddingTop: 28 + STATUS_INSET }}>
        <StatusBar style={theme.dark ? 'light' : 'dark'} />
        <LivingBg theme={theme} />
        <FadeInView dy={18} duration={420}>
          <Text style={{ color: theme.accent, fontSize: 13, fontWeight: '800', letterSpacing: 1.4 }}>BENVINGUT/DA A</Text>
          <Text style={{ color: theme.text, fontSize: 30, fontWeight: '800', marginTop: 2 }}>PumpDown</Text>
          <Text style={{ color: theme.text, fontSize: 15, lineHeight: 22, marginTop: 10, fontWeight: '600' }}>
            Troba la gasolinera més barata a prop teu amb preus oficials del Ministeri, actualitzats al llarg del dia.
          </Text>
        </FadeInView>
        <FadeInView delay={140} dy={18} duration={420}>
          <View style={{ marginTop: 18, borderWidth: 1, borderColor: theme.cardBorder, backgroundColor: theme.card, borderRadius: 16, padding: 14 }}>
            <Text style={{ color: theme.text, fontSize: 13.5, fontWeight: '800' }}>Les teves dades</Text>
            <Text style={{ color: theme.textSoft, fontSize: 13, lineHeight: 20, marginTop: 6 }}>
              · La teva ubicació i les teves rutes es guarden només al mòbil.{'\n'}
              · Per als preus, l'app baixa una província sencera i filtra localment: el servidor de preus no rep la teva posició.{'\n'}
              · El mapa carrega imatges de la zona que miris (OpenFreeMap/OpenStreetMap).{'\n'}
              · Si cerques una adreça o crees una ruta, aquella consulta va al servei de cerca (Nominatim) o de rutes (OSRM).{'\n\n'}
              Res de comptes, res d'analytics, res de backend propi.
            </Text>
          </View>
        </FadeInView>
        <FadeInView delay={260} dy={18} duration={420}>
          <Pressable
            style={({ pressed }) => ({ backgroundColor: theme.chipOn, borderRadius: 14, paddingVertical: 15, alignItems: 'center', marginTop: 22, opacity: pressed ? 0.85 : 1, transform: [{ scale: pressed ? 0.98 : 1 }] })}
            onPress={() => useStore.getState().dismissPrivacyNote()}
            accessibilityRole="button"
          >
            <Text style={{ color: theme.chipOnText, fontWeight: '800', fontSize: 15 }}>Comença</Text>
          </Pressable>
          <Text style={{ color: theme.textSoft, fontSize: 11.5, textAlign: 'center', marginTop: 10 }}>
            Després et demanarem la ubicació. Si no la vols donar, pots cercar un municipi.
          </Text>
        </FadeInView>
      </View>
    );
  }

  return (
    <View style={[{ flex: 1, backgroundColor: theme.bg, paddingTop: STATUS_INSET }, Platform.OS === 'web' && ({ userSelect: 'none' } as object)]}>
      <StatusBar style={theme.dark ? 'light' : 'dark'} />
      <View style={{ flex: 1 }}>
        <MapScreen
          theme={theme}
          visible={tab === 'mapa'}
          locStatus={loc.status}
          onRetryLocation={loc.retry}
          onShowList={() => setTab('llista')}
        />
        {overlayTab && (
          <Animated.View
            pointerEvents={tab === 'mapa' ? 'none' : 'auto'}
            style={[StyleSheet.absoluteFill, { backgroundColor: theme.bg, opacity: overlayOpacity, zIndex: 50, elevation: 50 }]}
          >
            {settings.livingBg && <LivingBg theme={theme} />}
            <FadeInView key={overlayTab} dy={12} duration={240} style={{ flex: 1 }}>
              {overlayTab === 'llista' && <ListScreen theme={theme} onShowMap={() => setTab('mapa')} />}
              {overlayTab === 'rutes' && <RoutesScreen theme={theme} onShowMap={() => setTab('mapa')} />}
              {overlayTab === 'ajustos' && <SettingsScreen theme={theme} />}
            </FadeInView>
          </Animated.View>
        )}
      </View>
      <BottomNav tab={tab} onChange={setTab} theme={theme} />
      <UpdateToast theme={theme} bottom={NAV_CLEARANCE + 8} />
    </View>
  );
}
