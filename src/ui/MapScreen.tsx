import React, { useMemo, useState } from 'react';
import { View, Text, ScrollView, StyleSheet, Pressable, TextInput, ActivityIndicator, Linking, Platform } from 'react-native';
import { useStore, stationsFor, currentFuel, datasetTimeFor } from '../state/store';
import { cheapestNear, declutter, localAverage, stationsAlongRoute, withDistance, type StationWithDist } from '../data/analysis';
import { COMMON_FUELS } from '../data/fuelCatalog';
import { searchPlace } from '../data/geocode';
import { PriceMap } from './PriceMap';
import { Chip, StationCard, titleCase } from './components';
import type { Theme } from './theme';

const NEAR_KM = 8; // radi de la targeta "a prop teu"

export function MapScreen({ theme }: { theme: Theme }) {
  const { location, locationLabel, settings, routes, loading, error, datasets } = useStore();
  const fuel = currentFuel(settings);
  const stations = useMemo(() => stationsFor(datasets, fuel.id), [datasets, fuel.id]);
  const dsTime = useMemo(() => datasetTimeFor(datasets, fuel.id), [datasets, fuel.id]);
  const [manual, setManual] = useState('');
  const [searching, setSearching] = useState(false);
  const [selected, setSelected] = useState<StationWithDist | null>(null);

  const analysis = useMemo(() => {
    if (!location || stations.length === 0) return null;
    const near = cheapestNear(stations, location, NEAR_KM, 10);
    const avg = localAverage(stations, location, 8);
    const cheapest = near[0] ?? null;
    const cheapIds = new Set(near.filter((s) => s.price <= (cheapest?.price ?? 0) + 0.05).map((s) => s.id));
    const routeMatches = routes.flatMap((r) => stationsAlongRoute(stations, r, avg, settings.corridorKm));
    const inRadius = withDistance(stations, location).filter((s) => s.distKm <= settings.radiusKm);
    const mapStations = declutter(inRadius, 0.6, 50);
    const wider = inRadius.sort((a, b) => a.price - b.price)[0] ?? null;
    return { near, avg, cheapest, cheapIds, routeMatches, mapStations, wider };
  }, [location, stations, settings.radiusKm, settings.corridorKm, routes]);

  const saving = analysis?.avg != null && analysis.cheapest ? analysis.avg - analysis.cheapest.price : null;
  const widerBetter =
    analysis?.wider && analysis.cheapest && analysis.wider.id !== analysis.cheapest.id && analysis.wider.price < analysis.cheapest.price - 0.001
      ? analysis.wider
      : null;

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
        onSelectStation={(s) => {
          const d = location ? withDistance([s], location)[0] : { ...s, distKm: 0 };
          setSelected(d);
        }}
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

      {!settings.seenPrivacyNote && (
        <Pressable style={[styles.privacy, { backgroundColor: theme.card, borderColor: theme.cardBorder }]} onPress={() => useStore.getState().dismissPrivacyNote()}>
          <Text style={{ color: theme.textSoft, fontSize: 11 }}>
            La teva ubicació es guarda només al mòbil: per als preus es baixa la província sencera. Cerca d'adreces i càlcul de rutes sí fan consultes externes (Nominatim/OSRM). Detalls a Ajustos. <Text style={{ color: theme.accent, fontWeight: '700' }}>Entès</Text>
          </Text>
        </Pressable>
      )}

      <View style={[styles.sheet, { backgroundColor: theme.dark ? 'rgba(8,20,34,0.94)' : theme.card, borderColor: theme.cardBorder }]}>
        {selected ? (
          <>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={[styles.sheetTitle, { color: theme.text }]}>{titleCase(selected.rotulo)}</Text>
              <Pressable onPress={() => setSelected(null)}><Text style={{ color: theme.textSoft, fontWeight: '700' }}>✕</Text></Pressable>
            </View>
            <StationCard theme={theme} s={selected} saving={analysis?.avg != null ? analysis.avg - selected.price : null} />
            <Text style={{ color: theme.textSoft, fontSize: 11.5, marginTop: 8 }} numberOfLines={2}>
              {titleCase(selected.address)} · {titleCase(selected.municipio)}
            </Text>
            <Pressable
              style={[styles.dirBtn, { borderColor: theme.accent }]}
              onPress={() => {
                const url = Platform.OS === 'android'
                  ? `google.navigation:q=${selected.lat},${selected.lon}`
                  : `https://www.google.com/maps/dir/?api=1&destination=${selected.lat},${selected.lon}`;
                Linking.openURL(url).catch(() => {});
              }}
            >
              <Text style={{ color: theme.accent, fontWeight: '700', fontSize: 13 }}>Com arribar-hi</Text>
            </Pressable>
          </>
        ) : (
          <>
            <Text style={[styles.sheetTitle, { color: theme.text }]}>La més barata a prop teu (fins a {NEAR_KM} km)</Text>
            {analysis?.cheapest ? (
              <StationCard theme={theme} s={analysis.cheapest} saving={saving} />
            ) : (
              <Text style={{ color: theme.textSoft, marginTop: 8 }}>
                {loading ? 'Baixant preus oficials…' : error ?? 'No hi ha estacions amb preu per a aquest combustible en aquesta zona.'}
              </Text>
            )}
            {widerBetter && (
              <Text style={{ color: theme.textSoft, fontSize: 11.5, marginTop: 8 }}>
                Més barata dins de {settings.radiusKm} km: {titleCase(widerBetter.rotulo)} a {widerBetter.distKm.toFixed(1).replace('.', ',')} km · {widerBetter.price.toFixed(3).replace('.', ',')} €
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
          </>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  top: { position: 'absolute', top: 14, left: 14, right: 14 },
  brand: { fontSize: 20, fontWeight: '800' },
  subl: { fontSize: 10.5, fontWeight: '600', letterSpacing: 1.2, textTransform: 'uppercase', marginTop: 2 },
  privacy: { position: 'absolute', top: 108, left: 14, right: 14, borderRadius: 12, borderWidth: 1, padding: 10 },
  sheet: {
    position: 'absolute', left: 0, right: 0, bottom: 0,
    borderTopLeftRadius: 22, borderTopRightRadius: 22, borderTopWidth: 1,
    padding: 16, paddingBottom: 30,
  },
  sheetTitle: { fontSize: 15, fontWeight: '700' },
  dirBtn: { marginTop: 10, borderWidth: 1.5, borderRadius: 12, paddingVertical: 8, alignItems: 'center' },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 10 },
  emptyTitle: { fontSize: 22, fontWeight: '800' },
  emptyText: { fontSize: 13, textAlign: 'center' },
  input: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 10, width: '100%', fontSize: 15, marginTop: 8 },
});
