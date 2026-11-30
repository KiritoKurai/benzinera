import React, { useState } from 'react';
import { View, Text, TextInput, Pressable, ScrollView, StyleSheet, ActivityIndicator, Linking } from 'react-native';
import { useStore } from '../state/store';
import { searchPlace, type GeocodeResult } from '../data/geocode';
import { routeGeometry } from '../data/routing';
import type { Theme } from '../ui/theme';
import type { LatLon } from '../data/types';

type Endpoint = (LatLon & { label: string }) | null;

function EndpointPicker({ theme, label, value, onPick, useGps }: {
  theme: Theme; label: string; value: Endpoint; onPick: (e: Endpoint) => void; useGps: () => Endpoint;
}) {
  const [q, setQ] = useState('');
  const [results, setResults] = useState<GeocodeResult[]>([]);
  const [busy, setBusy] = useState(false);
  return (
    <View style={{ marginTop: 12 }}>
      <Text style={{ color: theme.text, fontWeight: '700', fontSize: 13 }}>{label}</Text>
      <View style={{ flexDirection: 'row', gap: 8, marginTop: 6 }}>
        <TextInput
          style={[styles.input, { flex: 1, color: theme.text, borderColor: theme.cardBorder, backgroundColor: theme.card }]}
          placeholder="Adreça o municipi"
          placeholderTextColor={theme.textSoft}
          value={q}
          onChangeText={setQ}
          onSubmitEditing={async () => {
            setBusy(true);
            try { setResults(await searchPlace(q)); } finally { setBusy(false); }
          }}
        />
        <Pressable style={[styles.smallBtn, { backgroundColor: theme.chipOn }]} onPress={() => onPick(useGps())}>
          <Text style={{ color: theme.dark ? '#04222e' : '#fbe9d0', fontSize: 11.5, fontWeight: '700' }}>GPS</Text>
        </Pressable>
      </View>
      {busy && <ActivityIndicator color={theme.accent} style={{ marginTop: 6 }} />}
      {results.map((r) => (
        <Pressable key={r.label} onPress={() => { onPick({ lat: r.lat, lon: r.lon, label: r.label.split(',')[0] }); setResults([]); setQ(''); }}>
          <Text style={{ color: theme.textSoft, fontSize: 12, paddingVertical: 6 }} numberOfLines={1}>{r.label}</Text>
        </Pressable>
      ))}
      {value && <Text style={{ color: theme.accent, fontSize: 12, marginTop: 4 }}>✓ {value.label}</Text>}
    </View>
  );
}

export function RoutesScreen({ theme, onShowMap }: { theme: Theme; onShowMap?: () => void }) {
  const { routes, location } = useStore();
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [origin, setOrigin] = useState<Endpoint>(null);
  const [dest, setDest] = useState<Endpoint>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const useGps = () => (location ? { ...location, label: 'La meva ubicació' } : null);

  return (
    <ScrollView style={{ flex: 1, backgroundColor: theme.bg }} contentContainerStyle={{ padding: 16, paddingTop: 54 }}>
      <Text style={[styles.h1, { color: theme.text }]}>Les teves rutes</Text>
      <Text style={{ color: theme.textSoft, fontSize: 12, marginTop: 4 }}>
        Afegeix els trajectes habituals i et direm quines gasolineres del camí són més barates que les del teu voltant. Les rutes es guarden només al mòbil; per calcular el traçat, l'origen i la destinació s'envien una vegada al servidor públic de rutes (OSRM).
      </Text>

      {routes.map((r) => (
        <View key={r.id} style={[styles.routeCard, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
          <View style={{ flex: 1 }}>
            <Text style={{ color: theme.text, fontWeight: '700', fontSize: 14 }}>{r.name}</Text>
            <Text style={{ color: theme.textSoft, fontSize: 11.5, marginTop: 2 }}>
              {r.origin.label} → {r.dest.label} · {r.geometry.length > 1 ? 'traçat calculat' : 'pendent de calcular'}
            </Text>
            <View style={{ flexDirection: 'row', gap: 16, marginTop: 8 }}>
              <Pressable
                hitSlop={6}
                onPress={() => {
                  // emmarca TOT el traçat (no només l'origen) i salta al mapa
                  const pts = r.geometry.length > 1 ? r.geometry : [r.origin, r.dest];
                  const lats = pts.map((p) => p.lat);
                  const lons = pts.map((p) => p.lon);
                  const pad = 0.02;
                  useStore.getState().requestMapFit(
                    { lat: Math.max(...lats) + pad, lon: Math.max(...lons) + pad },
                    { lat: Math.min(...lats) - pad, lon: Math.min(...lons) - pad },
                  );
                  useStore.getState().setLocation({ lat: r.origin.lat, lon: r.origin.lon }, r.origin.label);
                  onShowMap?.();
                }}
              >
                <Text style={{ color: theme.accent, fontSize: 12, fontWeight: '700' }}>Veure al mapa</Text>
              </Pressable>
              <Pressable
                hitSlop={6}
                onPress={() =>
                  Linking.openURL(
                    `https://www.google.com/maps/dir/?api=1&origin=${r.origin.lat},${r.origin.lon}&destination=${r.dest.lat},${r.dest.lon}&travelmode=driving`,
                  ).catch(() => {})
                }
              >
                <Text style={{ color: theme.accent, fontSize: 12, fontWeight: '700' }}>Obre a Google Maps</Text>
              </Pressable>
            </View>
          </View>
          <Pressable onPress={() => useStore.getState().removeRoute(r.id)}>
            <Text style={{ color: theme.accent, fontSize: 12, fontWeight: '700' }}>Elimina</Text>
          </Pressable>
        </View>
      ))}

      {!adding ? (
        <Pressable style={[styles.addBtn, { backgroundColor: theme.chipOn }]} onPress={() => setAdding(true)}>
          <Text style={{ color: theme.dark ? '#04222e' : '#fbe9d0', fontWeight: '800', fontSize: 14 }}>+ Nova ruta</Text>
        </Pressable>
      ) : (
        <View style={[styles.routeCard, { backgroundColor: theme.card, borderColor: theme.cardBorder, marginTop: 14 }]}>
          <TextInput
            style={[styles.input, { color: theme.text, borderColor: theme.cardBorder, backgroundColor: theme.bg }]}
            placeholder="Nom (p. ex. Casa → Feina)"
            placeholderTextColor={theme.textSoft}
            value={name}
            onChangeText={setName}
          />
          <EndpointPicker theme={theme} label="Origen" value={origin} onPick={setOrigin} useGps={useGps} />
          <EndpointPicker theme={theme} label="Destinació" value={dest} onPick={setDest} useGps={useGps} />
          {err && <Text style={{ color: theme.accent, fontSize: 12, marginTop: 8 }}>{err}</Text>}
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
            <Pressable
              style={[styles.addBtn, { flex: 1, backgroundColor: theme.chipOn, opacity: name && origin && dest ? 1 : 0.4 }]}
              disabled={!name || !origin || !dest || busy}
              onPress={async () => {
                setBusy(true); setErr(null);
                try {
                  const geometry = await routeGeometry(origin!, dest!);
                  useStore.getState().addRoute({
                    id: `r${Date.now()}`,
                    name: name.trim(),
                    origin: origin!,
                    dest: dest!,
                    geometry,
                  });
                  setAdding(false); setName(''); setOrigin(null); setDest(null);
                } catch {
                  setErr('No s\'ha pogut calcular el traçat. Torna-ho a provar.');
                } finally { setBusy(false); }
              }}
            >
              <Text style={{ color: theme.dark ? '#04222e' : '#fbe9d0', fontWeight: '800' }}>{busy ? 'Calculant…' : 'Desa la ruta'}</Text>
            </Pressable>
            <Pressable style={[styles.addBtn, { flex: 1, backgroundColor: 'transparent', borderWidth: 1, borderColor: theme.cardBorder }]} onPress={() => setAdding(false)}>
              <Text style={{ color: theme.textSoft, fontWeight: '700' }}>Cancel·la</Text>
            </Pressable>
          </View>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  h1: { fontSize: 22, fontWeight: '800' },
  input: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 9, fontSize: 14 },
  smallBtn: { borderRadius: 12, paddingHorizontal: 14, justifyContent: 'center' },
  addBtn: { borderRadius: 14, paddingVertical: 13, alignItems: 'center', marginTop: 14 },
  routeCard: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderRadius: 14, padding: 13, marginTop: 12 },
});
