import React, { useState } from 'react';
import { View, Text, TextInput, Pressable, ScrollView, StyleSheet, ActivityIndicator, Linking, Alert, Keyboard, Platform } from 'react-native';
import { NAV_CLEARANCE } from './BottomNav';
import { FadeInView, PressScale } from './motion';
import { useBackLayer } from './useBackLayer';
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
  const [msg, setMsg] = useState<string | null>(null);
  const search = async () => {
    const t = q.trim();
    if (t.length < 3) return setMsg('Escriu almenys 3 lletres.');
    setBusy(true);
    setMsg(null);
    try {
      const r = await searchPlace(t);
      setResults(r);
      if (r.length === 0) setMsg(`No he trobat «${t}».`);
    } catch {
      setMsg('No s\'ha pogut cercar. Comprova la connexió.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <View style={{ marginTop: 12 }}>
      <Text style={{ color: theme.text, fontWeight: '700', fontSize: 13 }}>{label}</Text>
      <View style={{ flexDirection: 'row', gap: 8, marginTop: 6 }}>
        <TextInput
          style={[styles.input, { flex: 1, color: theme.text, borderColor: theme.cardBorder, backgroundColor: theme.card }]}
          placeholder="Adreça o municipi"
          placeholderTextColor={theme.textSoft}
          value={q}
          onChangeText={(t) => { setQ(t); setMsg(null); }}
          onSubmitEditing={search}
          returnKeyType="search"
        />
        <Pressable
          style={({ pressed }) => [styles.smallBtn, { backgroundColor: theme.chipOn, opacity: pressed ? 0.75 : 1 }]}
          accessibilityLabel={`${label}: la meva ubicació`}
          onPress={() => {
            const g = useGps();
            if (!g) return setMsg('Encara no tinc la teva ubicació. Cerca una adreça.');
            setMsg(null);
            setResults([]);
            onPick(g);
          }}
        >
          <Text style={{ color: theme.dark ? '#04222e' : '#fbe9d0', fontSize: 11.5, fontWeight: '700' }}>GPS</Text>
        </Pressable>
      </View>
      {busy && <ActivityIndicator color={theme.accent} style={{ marginTop: 6 }} />}
      {msg && <Text style={{ color: theme.warn, fontSize: 12, marginTop: 6 }}>{msg}</Text>}
      {results.length > 0 && (
        <FadeInView dy={-6} duration={180}>
          <View style={{ marginTop: 6, borderWidth: 1, borderColor: theme.cardBorder, borderRadius: 12, overflow: 'hidden' }}>
            {results.map((r, i) => {
              const [head, ...rest] = r.label.split(',');
              return (
                <Pressable
                  key={`${r.lat},${r.lon},${i}`}
                  onPress={() => { Keyboard.dismiss(); onPick({ lat: r.lat, lon: r.lon, label: head }); setResults([]); setQ(''); }}
                  style={({ pressed }) => ({ paddingHorizontal: 12, paddingVertical: 9, borderTopWidth: i ? StyleSheet.hairlineWidth : 0, borderColor: theme.cardBorder, opacity: pressed ? 0.6 : 1 })}
                >
                  <Text style={{ color: theme.text, fontSize: 13, fontWeight: '700' }} numberOfLines={1}>{head}</Text>
                  <Text style={{ color: theme.textSoft, fontSize: 11 }} numberOfLines={1}>{rest.join(',').trim()}</Text>
                </Pressable>
              );
            })}
          </View>
        </FadeInView>
      )}
      {value && (
        <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 6, gap: 8 }}>
          <Text style={{ color: theme.accent, fontSize: 13, fontWeight: '700', flex: 1 }} numberOfLines={1}>✓ {value.label}</Text>
          <Pressable onPress={() => onPick(null)} hitSlop={8} accessibilityLabel={`Canvia ${label.toLowerCase()}`}>
            <Text style={{ color: theme.textSoft, fontSize: 12, fontWeight: '700' }}>Canvia</Text>
          </Pressable>
        </View>
      )}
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
  const autoName = origin && dest ? `${origin.label} → ${dest.label}` : '';
  const canSave = !!origin && !!dest && !busy;
  const resetForm = () => {
    setAdding(false); setName(''); setOrigin(null); setDest(null); setErr(null);
  };
  useBackLayer(adding, resetForm);

  const confirmRemove = (id: string, label: string) => {
    const doIt = () => useStore.getState().removeRoute(id);
    if (Platform.OS === 'web') return doIt();
    Alert.alert('Eliminar la ruta?', `«${label}» deixarà de sortir al mapa i als suggeriments.`, [
      { text: 'Cancel·la', style: 'cancel' },
      { text: 'Elimina', style: 'destructive', onPress: doIt },
    ]);
  };

  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 16, paddingTop: 54, paddingBottom: NAV_CLEARANCE + 60 }} keyboardShouldPersistTaps="handled">
      <Text style={[styles.h1, { color: theme.text }]}>Les teves rutes</Text>
      <Text style={{ color: theme.textSoft, fontSize: 12, marginTop: 4 }}>
        Afegeix els trajectes habituals i et direm quines gasolineres del camí són més barates que les del teu voltant. Les rutes es guarden només al mòbil; per calcular el traçat, l'origen i la destinació s'envien una vegada al servidor públic de rutes (OSRM).
      </Text>

      {routes.length === 0 && !adding && (
        <FadeInView>
          <View style={[styles.routeCard, { backgroundColor: theme.card, borderColor: theme.cardBorder, borderStyle: 'dashed' }]}>
            <Text style={{ color: theme.textSoft, fontSize: 13, lineHeight: 19, flex: 1 }}>
              Encara no tens cap ruta. Afegeix-ne una (p. ex. de casa a la feina) i al mapa veuràs les benzineres barates del camí.
            </Text>
          </View>
        </FadeInView>
      )}
      {routes.map((r, idx) => (
        <FadeInView key={r.id} delay={Math.min(idx, 6) * 50}>
        <View style={[styles.routeCard, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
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
          <Pressable onPress={() => confirmRemove(r.id, r.name)} hitSlop={8} accessibilityLabel={`Elimina la ruta ${r.name}`}>
            <Text style={{ color: theme.warn, fontSize: 12, fontWeight: '700' }}>Elimina</Text>
          </Pressable>
        </View>
        </FadeInView>
      ))}

      {!adding ? (
        <PressScale style={[styles.addBtn, { backgroundColor: theme.chipOn }]} onPress={() => setAdding(true)} scaleTo={0.97}>
          <Text style={{ color: theme.dark ? '#04222e' : '#fbe9d0', fontWeight: '800', fontSize: 14 }}>+ Nova ruta</Text>
        </PressScale>
      ) : (
        <FadeInView dy={14}>
        <View style={[styles.routeCard, { backgroundColor: theme.card, borderColor: theme.cardBorder, marginTop: 14, flexDirection: 'column', alignItems: 'stretch' }]}>
          <TextInput
            style={[styles.input, { color: theme.text, borderColor: theme.cardBorder, backgroundColor: theme.bg }]}
            placeholder={autoName ? `Nom (per defecte: ${autoName})` : 'Nom (opcional, p. ex. Casa → Feina)'}
            placeholderTextColor={theme.textSoft}
            value={name}
            onChangeText={setName}
          />
          <EndpointPicker theme={theme} label="Origen" value={origin} onPick={setOrigin} useGps={useGps} />
          <EndpointPicker theme={theme} label="Destinació" value={dest} onPick={setDest} useGps={useGps} />
          {err && <Text style={{ color: theme.accent, fontSize: 12, marginTop: 8 }}>{err}</Text>}
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
            <Pressable
              style={[styles.addBtn, { flex: 1, backgroundColor: theme.chipOn, opacity: canSave ? 1 : 0.4 }]}
              disabled={!canSave}
              onPress={async () => {
                Keyboard.dismiss();
                setBusy(true); setErr(null);
                try {
                  const geometry = await routeGeometry(origin!, dest!);
                  useStore.getState().addRoute({
                    id: `r${Date.now()}`,
                    name: name.trim() || autoName,
                    origin: origin!,
                    dest: dest!,
                    geometry,
                  });
                  resetForm();
                } catch {
                  setErr('No s\'ha pogut calcular el traçat. Torna-ho a provar.');
                } finally { setBusy(false); }
              }}
            >
              <Text style={{ color: theme.dark ? '#04222e' : '#fbe9d0', fontWeight: '800' }}>{busy ? 'Calculant…' : 'Desa la ruta'}</Text>
            </Pressable>
            <Pressable style={[styles.addBtn, { flex: 1, backgroundColor: 'transparent', borderWidth: 1, borderColor: theme.cardBorder }]} onPress={resetForm}>
              <Text style={{ color: theme.textSoft, fontWeight: '700' }}>Cancel·la</Text>
            </Pressable>
          </View>
          {!origin || !dest ? (
            <Text style={{ color: theme.textSoft, fontSize: 11.5, marginTop: 8, textAlign: 'center' }}>Tria l'origen i la destinació per desar-la.</Text>
          ) : null}
        </View>
        </FadeInView>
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
