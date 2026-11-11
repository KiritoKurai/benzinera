import React, { useMemo, useState } from 'react';
import { View, Text, ScrollView, StyleSheet, Pressable, TextInput, ActivityIndicator } from 'react-native';
import { useStore, stationsFor, currentFuel, datasetTimeFor } from '../state/store';
import { cheapestNear, localAverage, stationsAlongRoute, withDistance } from '../data/analysis';
import { COMMON_FUELS } from '../data/fuelCatalog';
import { searchPlace } from '../data/geocode';
import { PriceMap } from './PriceMap';
import { Chip, StationCard, titleCase } from './components';
import type { Theme } from './theme';

export function MapScreen({ theme }: { theme: Theme }) {
  const { location, locationLabel, settings, routes, loading, error, datasets } = useStore();
  const fuel = currentFuel(settings);
  const stations = useMemo(() => stationsFor(datasets, fuel.id), [datasets, fuel.id]);
  const dsTime = useMemo(() => datasetTimeFor(datasets, fuel.id), [datasets, fuel.id]);
  const [manual, setManual] = useState('');
  const [searching, setSearching] = useState(false);

  const analysis = useMemo(() => {
    if (!location || stations.length === 0) return null;
    const near = cheapestNear(stations, location, 8, 10); // "a prop teu": radi curt
    const avg = localAverage(stations, location, 8);
    const cheapest = near[0] ?? null;
    const cheapIds = new Set(near.filter((s) => s.price <= (cheapest?.price ?? 0) + 0.05).map((s) => s.id));
    const routeMatches = routes.flatMap((r) => stationsAlongRoute(stations, r, avg, settings.corridorKm));
    const mapStations = withDistance(stations, location)
      .filter((s) => s.distKm <= settings.radiusKm)
      .sort((a, b) => a.distKm - b.distKm) // les més properes primer: no queden tallades pel límit
      .slice(0, 120);
    return { near, avg, cheapest, cheapIds, routeMatches, mapStations };
  }, [location, stations, settings.radiusKm, settings.corridorKm, routes]);

  const saving = analysis?.avg != null && analysis.cheapest ? analysis.avg - analysis.cheapest.price : null;

  if (!location) {
    return (
      <View style={[styles.empty, { backgroundColor: theme.bg }]}>
        <Text style={[styles.emptyTitle, { color: theme.text }]}>On ets?</Text>
        <Text style={[styles.emptyText, { color: theme.textSoft }]}>
          Activa la ubicació o escriu un municipi per veure les gasolineres properes amb els preus actuals.
        </Text>
        <TextInput
          style={[styles.input, { color: theme.text, borderColor: theme.cardBorder, backgroundColor: theme.card }]}
          placeholder="P. ex. Sabadell"
          placeholderTextColor={theme.textSoft}
          value={manual}
          onChangeText={setManual}
          onSubmitEditing={async () => {
            setSearching(true);
            try {
              const r = await searchPlace(manual);
              if (r[0]) useStore.getState().setLocation({ lat: r[0].lat, lon: r[0].lon }, r[0].label.split(',')[0]);
            } finally {
              setSearching(false);
            }
          }}
        />
        {searching && <ActivityIndicator color={theme.accent} />}
        {error && <Text style={{ color: theme.accent, marginTop: 8 }}>{error}</Text>}
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <PriceMap
        theme={theme}
        center={location}
        stations={analysis?.mapStations ?? []}
        cheapestIds={analysis?.cheapIds ?? new Set()}
        routes={routes}
      />
      <View style={styles.top} pointerEvents="box-none">
        <Text style={[styles.brand, { color: theme.text }]}>Benzinera</Text>
        <Text style={[styles.subl, { color: theme.dark ? '#7dd3fc' : '#a5714d' }]}>
          {locationLabel ? titleCase(locationLabel) : 'La teva zona'} · ara{loading ? ' · actualitzant…' : ''}
        </Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 8 }}>
          {COMMON_FUELS.map((f) => (
            <Chip key={f.id} theme={theme} label={f.short} on={f.id === fuel.id} onPress={() => useStore.getState().setFuel(f.id)} />
          ))}
        </ScrollView>
      </View>
      <View style={[styles.sheet, { backgroundColor: theme.dark ? 'rgba(8,20,34,0.94)' : theme.card, borderColor: theme.cardBorder }]}>
        <Text style={[styles.sheetTitle, { color: theme.text }]}>La més barata a prop teu</Text>
        {analysis?.cheapest ? (
          <StationCard theme={theme} s={analysis.cheapest} saving={saving} />
        ) : (
          <Text style={{ color: theme.textSoft, marginTop: 8 }}>
            {loading ? 'Baixant preus oficials…' : error ?? 'No hi ha estacions amb preu per a aquest combustible en aquesta zona.'}
          </Text>
        )}
        {analysis && analysis.routeMatches.length > 0 && (
          <View style={{ marginTop: 10 }}>
            <Text style={[styles.sheetTitle, { color: theme.text, fontSize: 13 }]}>Pel camí de les teves rutes</Text>
            {analysis.routeMatches.slice(0, 3).map((m) => (
              <Text key={m.station.id + m.routeId} style={{ color: theme.textSoft, fontSize: 12, marginTop: 4 }}>
                {titleCase(m.station.rotulo)} · {m.station.price.toFixed(3).replace('.', ',')} € ·{' '}
                {routes.find((r) => r.id === m.routeId)?.name}
              </Text>
            ))}
          </View>
        )}
        {dsTime && (
          <Text style={{ color: theme.textSoft, fontSize: 10, marginTop: 10, marginBottom: 44 }}>
            Preus oficials del Ministeri · dades del {dsTime}
          </Text>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  top: { position: 'absolute', top: 14, left: 14, right: 14 },
  brand: { fontSize: 20, fontWeight: '800' },
  subl: { fontSize: 10.5, fontWeight: '600', letterSpacing: 1.2, textTransform: 'uppercase', marginTop: 2 },
  sheet: {
    position: 'absolute', left: 0, right: 0, bottom: 0,
    borderTopLeftRadius: 22, borderTopRightRadius: 22, borderTopWidth: 1,
    padding: 16, paddingBottom: 30,
  },
  sheetTitle: { fontSize: 15, fontWeight: '700' },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 10 },
  emptyTitle: { fontSize: 22, fontWeight: '800' },
  emptyText: { fontSize: 13, textAlign: 'center' },
  input: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 10, width: '100%', fontSize: 15, marginTop: 8 },
});
