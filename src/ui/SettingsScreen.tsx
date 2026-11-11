import React from 'react';
import { View, Text, Pressable, ScrollView, StyleSheet } from 'react-native';
import { useStore } from '../state/store';
import { THEMES, type Theme } from './theme';
import { COMMON_FUELS } from '../data/fuelCatalog';
import { Chip } from './components';

export function SettingsScreen({ theme }: { theme: Theme }) {
  const { settings } = useStore();
  return (
    <ScrollView style={{ flex: 1, backgroundColor: theme.bg }} contentContainerStyle={{ padding: 16, paddingTop: 54 }}>
      <Text style={[styles.h1, { color: theme.text }]}>Ajustos</Text>

      <Text style={[styles.h2, { color: theme.text }]}>Disseny</Text>
      <View style={{ flexDirection: 'row', gap: 10, marginTop: 8 }}>
        {(Object.keys(THEMES) as ('A' | 'B')[]).map((id) => {
          const t = THEMES[id];
          const on = settings.themeId === id;
          return (
            <Pressable
              key={id}
              onPress={() => useStore.getState().setTheme(id)}
              style={[styles.themeCard, { backgroundColor: t.bg, borderColor: on ? theme.accent : theme.cardBorder, borderWidth: on ? 2.5 : 1 }]}
            >
              <View style={{ flexDirection: 'row', gap: 5 }}>
                <View style={{ width: 18, height: 18, borderRadius: 9, backgroundColor: t.accent }} />
                <View style={{ width: 18, height: 18, borderRadius: 9, backgroundColor: t.chipOn }} />
                <View style={{ width: 18, height: 18, borderRadius: 9, backgroundColor: t.card, borderWidth: 1, borderColor: t.cardBorder }} />
              </View>
              <Text style={{ color: t.text, fontWeight: '700', fontSize: 13, marginTop: 8 }}>{t.name}</Text>
            </Pressable>
          );
        })}
      </View>

      <Text style={[styles.h2, { color: theme.text }]}>Combustible per defecte</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 8, gap: 0 }}>
        {COMMON_FUELS.map((f) => (
          <View key={f.id} style={{ marginBottom: 6 }}>
            <Chip theme={theme} label={f.name} on={f.id === settings.fuelId} onPress={() => useStore.getState().setFuel(f.id)} />
          </View>
        ))}
      </View>

      <Text style={[styles.h2, { color: theme.text }]}>Radi de cerca</Text>
      <View style={{ flexDirection: 'row', marginTop: 8 }}>
        {[10, 25, 50].map((r) => (
          <Chip
            key={r}
            theme={theme}
            label={`${r} km`}
            on={settings.radiusKm === r}
            onPress={() => useStore.setState((s) => ({ settings: { ...s.settings, radiusKm: r } }))}
          />
        ))}
      </View>

      <Text style={[styles.h2, { color: theme.text }]}>Dades i privacitat</Text>
      <Text style={{ color: theme.textSoft, fontSize: 12, lineHeight: 18 }}>
        Preus: registre oficial del Ministeri d'Indústria (Geoportal de Gasolineres), actualitzat al llarg del dia.{'\n'}
        Mapa: © OpenStreetMap © OpenMapTiles · OpenFreeMap.{'\n'}
        Rutes: OSRM (demo) · Cerca d'adreces: Nominatim (OSM).{'\n\n'}
        La teva ubicació i les teves rutes es guarden només al mòbil. Per mostrar preus, l'app baixa les dades d'una província sencera i filtra localment: el servidor de preus no rep mai la teva posició exacta.
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  h1: { fontSize: 22, fontWeight: '800' },
  h2: { fontSize: 14, fontWeight: '700', marginTop: 22 },
  themeCard: { flex: 1, borderRadius: 14, padding: 12 },
});
