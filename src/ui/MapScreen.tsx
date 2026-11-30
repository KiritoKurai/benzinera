import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, ScrollView, StyleSheet, Pressable, TextInput, ActivityIndicator, Linking, PanResponder, LayoutAnimation, Platform, UIManager, Vibration, Keyboard, Animated, Easing } from 'react-native';
import { useStore, stationsFor, currentFuel, datasetTimeFor, fetchedAtFor, activeDiscounts } from '../state/store';
import { localAverage, stationsAlongRoute, withDistance } from '../data/analysis';
import { applyDiscountsAll, applyDiscounts, type PricedStation } from '../data/discounts';
import { bestStops } from '../data/suggestions';
import { COMMON_FUELS } from '../data/fuelCatalog';
import { searchPlace, type GeocodeResult } from '../data/geocode';
import { useBackLayer } from './useBackLayer';
import { getDevicePosition } from './useLocation';
import { haversineKm, distToPolylineKm } from '../data/geo';
import { PriceMap } from './PriceMap';
import { FadeInView, PressScale, Pulse } from './motion';

if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}
const sheetSpring = LayoutAnimation.create(260, LayoutAnimation.Types.spring, LayoutAnimation.Properties.scaleXY);

// Haptics només en natiu; a la web no hi ha mòdul
function hapticTap() {
  if (Platform.OS === 'web') return;
  try {
    Vibration.vibrate(10);
  } catch {}
}
import { Chip, titleCase, fmtAddress, SkeletonRows, elevation, AnimatedNumber } from './components';
import { StationDetail } from './StationDetail';
import { formatAge } from './formatAge';
import { NAV_CLEARANCE } from './BottomNav';
import type { Theme } from './theme';

const NEAR_KM = 8; // radi del rànquing "a prop teu"

function fmt(n: number, dec = 3): string {
  return n.toFixed(dec).replace('.', ',');
}

/** Lupa dibuixada amb vistes (sense emoji: a Android alguns glifs no existeixen). */
function Magnifier({ color }: { color: string }) {
  return (
    <View style={{ width: 13, height: 13 }}>
      <View style={{ width: 9, height: 9, borderRadius: 5, borderWidth: 1.6, borderColor: color }} />
      <View
        style={{
          position: 'absolute',
          right: 0.5,
          bottom: 0.5,
          width: 1.8,
          height: 5.5,
          borderRadius: 1,
          backgroundColor: color,
          transform: [{ rotate: '-45deg' }],
        }}
      />
    </View>
  );
}

function Kpi({ theme, label, value, sub, valueColor, delay = 0 }: { theme: Theme; label: string; value: string; sub: string; valueColor?: string; delay?: number }) {
  return (
    <FadeInView delay={delay} style={{ flex: 1 }}>
      <View
        style={[
          styles.kpi,
          {
            backgroundColor: theme.surfaceAlt,
            borderColor: theme.cardBorder,
          },
        ]}
      >
        <Text style={[styles.kpiLabel, { color: theme.textSoft }]} numberOfLines={1}>
          {label}
        </Text>
        <Text style={[styles.kpiValue, { color: valueColor ?? theme.text }]} numberOfLines={1}>
          {value}
        </Text>
        <Text style={[styles.kpiSub, { color: theme.textSoft }]} numberOfLines={2}>
          {sub}
        </Text>
      </View>
    </FadeInView>
  );
}

function RankRow({
  theme,
  rank,
  s,
  onPress,
}: {
  theme: Theme;
  rank: number;
  s: PricedStation & { distKm: number };
  onPress: () => void;
}) {
  const first = rank === 1;
  const saldoColor = theme.gold;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [
        { opacity: pressed ? 0.7 : 1, transform: [{ scale: pressed ? 0.985 : 1 }] },
        styles.row,
        {
          backgroundColor: first ? theme.accentSoft : theme.surfaceAlt,
          borderColor: first ? theme.accentLine : 'transparent',
          borderWidth: 1,
        },
      ]}
    >
      <Text style={[styles.rank, { color: first ? theme.accent : theme.textSoft }]}>{rank}</Text>
      <View style={{ flex: 1 }}>
        <Text style={[styles.rowName, { color: theme.text }]} numberOfLines={1}>
          {titleCase(s.rotulo)} · {titleCase(s.municipio)}
        </Text>
        <Text style={[styles.rowDetail, { color: theme.textSoft }]} numberOfLines={1}>
          {s.distKm.toFixed(1).replace('.', ',')} km · {s.address ? fmtAddress(s.address) : s.horario || 'adreça no disponible'}
          {s.saldoCts > 0 && <Text style={{ color: saldoColor }}>{' · '}+{s.saldoCts} c/l saldo</Text>}
        </Text>
      </View>
      <View style={{ alignItems: 'flex-end' }}>
        <Text style={[styles.rowPrice, { color: theme.accent }]}>{fmt(s.effectivePrice)} €</Text>
        {s.instantCts > 0 && (
          <Text style={[styles.rowOld, { color: theme.textSoft }]}>{fmt(s.basePrice)}</Text>
        )}
      </View>
    </Pressable>
  );
}

export function MapScreen({
  theme,
  onShowList,
  visible = true,
  locStatus,
  onRetryLocation,
}: {
  theme: Theme;
  onShowList?: () => void;
  visible?: boolean;
  locStatus?: 'pending' | 'denied' | 'ok' | 'error';
  onRetryLocation?: () => void;
}) {
  const { location, locationLabel, locationApproximate, settings, routes, loading, error, datasets, discounts, sourceChecks } = useStore();
  const active = useMemo(() => activeDiscounts(discounts, sourceChecks), [discounts, sourceChecks]);
  const fuel = currentFuel(settings);
  const stations = useMemo(() => stationsFor(datasets, fuel.id), [datasets, fuel.id]);
  const dsTime = useMemo(() => datasetTimeFor(datasets, fuel.id), [datasets, fuel.id]);
  const fetchedAt = useMemo(() => fetchedAtFor(datasets, fuel.id), [datasets, fuel.id]);
  const [manual, setManual] = useState('');
  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState<GeocodeResult[] | null>(null);
  const [searchMsg, setSearchMsg] = useState<string | null>(null);
  const [selected, setSelected] = useState<PricedStation | null>(null);
  const [followTick, setFollowTick] = useState(0);
  const [centering, setCentering] = useState(false);
  const [locateError, setLocateError] = useState(false);
  type SheetMode = 'collapsed' | 'peek' | 'full';
  const [sheetMode, setSheetMode] = useState<SheetMode>('peek');
  const [sheetH, setSheetH] = useState(470);
  const sheetHRef = useRef(470);
  const sheetModeRef = useRef<SheetMode>('peek');
  sheetModeRef.current = sheetMode;
  // El full segueix el dit mentre l'arrossegues (amb resistència) i fa snap amb molla en deixar-lo.
  const dragY = useRef(new Animated.Value(0)).current;
  // Arrossega la barra: avall = més mapa, amunt = més informació (amb estats de snap)
  const sheetPan = useRef(
    PanResponder.create({
      // S'activa des de QUALSEVOL punt del full (no només la barreta) si el gest és vertical.
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dy) > 8 && Math.abs(g.dy) > Math.abs(g.dx) * 1.2,
      onPanResponderTerminationRequest: () => false,
      onPanResponderMove: (_, g) => {
        // cap avall lliure, cap amunt amb resistència (el full "s'estira")
        dragY.setValue(g.dy > 0 ? g.dy * 0.9 : -Math.min(34, Math.pow(-g.dy, 0.72)));
      },
      onPanResponderTerminate: () => {
        Animated.spring(dragY, { toValue: 0, useNativeDriver: true, speed: 18, bounciness: 6 }).start();
      },
      onPanResponderRelease: (_, g) => {
        const up = g.dy < -45 || g.vy < -0.5;
        const down = g.dy > 45 || g.vy > 0.5;
        if (up) {
          hapticTap();
          LayoutAnimation.configureNext(sheetSpring);
          setSheetMode((cur) => (cur === 'collapsed' ? 'peek' : 'full'));
          Animated.spring(dragY, { toValue: 0, useNativeDriver: true, speed: 16, bounciness: 5 }).start();
        } else if (down) {
          hapticTap();
          const cur = sheetModeRef.current;
          if (cur === 'full') {
            LayoutAnimation.configureNext(sheetSpring);
            setSheetMode('peek');
            Animated.spring(dragY, { toValue: 0, useNativeDriver: true, speed: 16, bounciness: 5 }).start();
          } else {
            // continua el moviment cap avall fins a la mida replegada i després canvia l'estat:
            // sense el salt de "tornar amunt i encongir-se"
            const target = Math.max(0, sheetHRef.current - 130);
            Animated.timing(dragY, { toValue: target, duration: 170, easing: Easing.out(Easing.quad), useNativeDriver: true }).start(() => {
              setSheetMode('collapsed');
              dragY.setValue(0);
            });
          }
        } else {
          Animated.spring(dragY, { toValue: 0, useNativeDriver: true, speed: 18, bounciness: 8 }).start();
        }
      },
    }),
  ).current;
  const mapFit = useStore((s) => s.mapFit);
  const trip = useStore((s) => s.trip);

  // La fitxa oberta segueix les dades: en canviar de combustible o refrescar preus, mostra el preu nou
  // (o es tanca si l'estació no ven aquest combustible) en lloc d'ensenyar un preu d'un altre producte.
  useEffect(() => {
    if (!selected) return;
    const fresh = stations.find((x) => x.id === selected.id);
    if (!fresh) {
      if (stations.length > 0) setSelected(null);
      return;
    }
    setSelected(applyDiscounts(fresh, active));
  }, [stations, active]); // eslint-disable-line react-hooks/exhaustive-deps

  // Enrere (Android): tanca primer la fitxa / el trajecte / la vista ampliada, i només després surt.
  useBackLayer(visible && !!results, () => setResults(null));
  useBackLayer(visible && (!!selected || !!trip || sheetMode === 'full'), () => {
    if (selected) setSelected(null);
    else if (trip) useStore.getState().setTrip(null);
    else {
      LayoutAnimation.configureNext(sheetSpring);
      setSheetMode('peek');
    }
  });

  const analysis = useMemo(() => {
    if (!location || stations.length === 0) return null;
    const pricedD = applyDiscountsAll(withDistance(stations, location), active) as (PricedStation & { distKm: number })[];
    const near = [...pricedD].filter((s) => s.distKm <= NEAR_KM).sort((a, b) => a.effectivePrice - b.effectivePrice).slice(0, 10);
    const avg = localAverage(stations, location, NEAR_KM);
    const cheapest = near[0] ?? null;
    const cheapIds = new Set(near.filter((s) => s.effectivePrice <= (cheapest?.effectivePrice ?? 0) + 0.05).map((s) => s.id));
    const routeMatches = routes.flatMap((r) => stationsAlongRoute(stations, r, avg, settings.corridorKm));
    const inRadius = pricedD.filter((s) => s.distKm <= settings.radiusKm);
    // TOTES les estacions del radi van al mapa com a icones individuals a la seva coordenada
    // (sense clústers ni límit; el motor del mapa només amaga TEXTOS de preu que xoquen).
    // El mapa mostra el preu EFECTIU si hi ha descomptes actius.
    // Durant una ruta només es mostren les benzineres a prop del traçat (evita el mur d'icones); la resta, al tancar la ruta.
    const mapSrc = trip && trip.geometry.length > 1 ? pricedD.filter((s) => distToPolylineKm(s, trip.geometry) <= 1.5) : inRadius;
    const mapStations = mapSrc.map((s) => ({ ...s, price: active.length ? s.effectivePrice : s.price }));
    const wider = [...inRadius].sort((a, b) => a.effectivePrice - b.effectivePrice)[0] ?? null;
    const discounted = inRadius
      .filter((s) => s.applied.length > 0)
      .sort((a, b) => a.effectivePrice - b.effectivePrice)[0] ?? null;
    const suggestions = bestStops(pricedD, location, routes, avg, {
      fillLitres: settings.fillLitres,
      corridorKm: settings.corridorKm,
      consumptionL100: settings.consumptionL100,
    });
    return { near, avg, cheapest, cheapIds, routeMatches, mapStations, wider, discounted, suggestions };
  }, [location, stations, active, settings.radiusKm, settings.corridorKm, settings.fillLitres, settings.consumptionL100, routes, trip]);

  const saving = analysis?.avg != null && analysis.cheapest ? analysis.avg - analysis.cheapest.effectivePrice : null;
  const fillLitres = useStore((st) => st.settings.fillLitres);
  const savingPerFill = saving !== null && saving > 0 ? saving * fillLitres : null;
  const widerBetter =
    analysis?.wider && analysis.cheapest && analysis.wider.id !== analysis.cheapest.id && analysis.wider.effectivePrice < analysis.cheapest.effectivePrice - 0.001
      ? analysis.wider
      : null;

  // Obrir/tancar la fitxa redimensiona el full amb una transició suau.
  const [focus, setFocus] = useState<{ lat: number; lon: number; tick: number } | null>(null);
  const openStation = (st: PricedStation | null) => {
    LayoutAnimation.configureNext(sheetSpring);
    setSelected(st);
    // obrir una fitxa amb el full replegat el torna a desplegar (replegar-lo després NO la tanca)
    if (st) {
      setSheetMode((m) => (m === 'collapsed' ? 'peek' : m));
      setFocus({ lat: st.lat, lon: st.lon, tick: Date.now() });
    }
  };

  const pickPlace = (r: GeocodeResult) => {
    Keyboard.dismiss();
    setResults(null);
    setSearchMsg(null);
    setSelected(null);
    const label = r.label.split(',')[0];
    setManual(label);
    useStore.getState().setLocation({ lat: r.lat, lon: r.lon }, label);
    setFollowTick((t) => t + 1);
  };

  const doSearch = async () => {
    const q = manual.trim();
    if (!q) return;
    if (q.length < 3) {
      setSearchMsg('Escriu almenys 3 lletres.');
      return;
    }
    setSearching(true);
    setSearchMsg(null);
    try {
      const r = await searchPlace(q);
      if (r.length === 0) setSearchMsg(`No he trobat «${q}». Prova amb el nom del municipi.`);
      else if (r.length === 1) pickPlace(r[0]);
      else setResults(r);
    } catch {
      setSearchMsg('No s\'ha pogut cercar ara mateix. Comprova la connexió.');
    } finally {
      setSearching(false);
    }
  };

  const clearSearch = () => {
    setManual('');
    setResults(null);
    setSearchMsg(null);
  };

  const resultsList = results && results.length > 0 && (
    <FadeInView dy={-6} duration={180}>
      <View style={[styles.results, { backgroundColor: theme.card, borderColor: theme.cardBorder }, elevation(theme, 2)]}>
        {results.map((r, i) => {
          const [head, ...rest] = r.label.split(',');
          return (
            <Pressable
              key={`${r.lat},${r.lon},${i}`}
              onPress={() => pickPlace(r)}
              style={({ pressed }) => [styles.resultRow, { borderTopWidth: i === 0 ? 0 : StyleSheet.hairlineWidth, borderColor: theme.cardBorder, opacity: pressed ? 0.6 : 1 }]}
            >
              <Text style={{ color: theme.text, fontSize: 13.5, fontWeight: '700' }} numberOfLines={1}>{head}</Text>
              <Text style={{ color: theme.textSoft, fontSize: 11.5, marginTop: 1 }} numberOfLines={1}>{rest.join(',').trim()}</Text>
            </Pressable>
          );
        })}
      </View>
    </FadeInView>
  );

  if (!location) {
    const waiting = locStatus === 'pending';
    return (
      <View style={[styles.empty, { backgroundColor: theme.bg }]}>
        <FadeInView style={{ width: '100%', alignItems: 'center', gap: 10 }}>
          <Text style={[styles.emptyTitle, { color: theme.text }]}>{waiting ? 'Buscant la teva posició…' : 'On ets?'}</Text>
          {waiting ? (
            <ActivityIndicator color={theme.accent} style={{ marginVertical: 6 }} />
          ) : (
            <Text style={[styles.emptyText, { color: theme.textSoft }]}>
              {locStatus === 'denied'
                ? 'Sense permís d\'ubicació no puc saber on ets. Escriu un municipi o torna a provar-ho.'
                : 'No he pogut obtenir la teva posició. Escriu un municipi o torna a provar-ho.'}
            </Text>
          )}
          <TextInput
            style={[styles.input, { color: theme.text, borderColor: theme.cardBorder, backgroundColor: theme.card }]}
            placeholder="Cerca un municipi (p. ex. Sabadell)"
            placeholderTextColor={theme.textSoft}
            value={manual}
            onChangeText={(t) => { setManual(t); setSearchMsg(null); }}
            onSubmitEditing={doSearch}
            returnKeyType="search"
          />
          <View style={{ width: '100%' }}>{resultsList}</View>
          {searching && <ActivityIndicator color={theme.accent} />}
          {searchMsg && <Text style={{ color: theme.warn, fontSize: 12.5, textAlign: 'center' }}>{searchMsg}</Text>}
          {error && <Text style={{ color: theme.warn, fontSize: 12.5, textAlign: 'center' }}>{error}</Text>}
          {!waiting && onRetryLocation && (
            <PressScale onPress={onRetryLocation} style={[styles.retryBtn, { backgroundColor: theme.chipOn }]}>
              <Text style={{ color: theme.chipOnText, fontWeight: '800', fontSize: 13.5 }}>◎  Fes servir la meva ubicació</Text>
            </PressScale>
          )}
        </FadeInView>
      </View>
    );
  }

  const age = fetchedAt ? formatAge(fetchedAt) : null;
  const offlineCached = !!error && age !== null;
  // "baixats fa N min" = hora de BAIXADA al mòbil; la data de generació del Ministeri surt al bàner offline.
  const subline = `${locationApproximate ? 'Zona aproximada' : (locationLabel ? titleCase(locationLabel) : 'La teva zona')} · ${fuel.short} · ${
    loading ? 'actualitzant…' : age !== null ? `baixats ${age}` : 'sense dades'
  }`;

  const top3 = analysis?.near.slice(0, 3) ?? [];
  const dk = analysis?.discounted ?? null;
  const dkProgram = dk?.applied[0]?.program?.replace(/\s*\(.*\)\s*/g, '') ?? null;

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <PriceMap
        theme={theme}
        center={location}
        stations={analysis?.mapStations ?? []}
        cheapestIds={analysis?.cheapIds ?? new Set()}
        routes={trip ? [] : routes}
        trip={trip}
        sheetMode={sheetMode}
        followTick={followTick}
        fitRequest={mapFit}
        focus={focus}
        selectedId={selected?.id ?? null}
        onSelectStation={(s) => {
          if (trip) useStore.getState().setTrip(null);
          hapticTap();
          // Les estacions del mapa porten el preu EFECTIU com a `price`: partim de l'original
          // per no aplicar el descompte dues vegades.
          const orig = stations.find((x) => x.id === s.id) ?? s;
          openStation(applyDiscounts(orig, active));
        }}
      />
      <Pressable
        accessibilityLabel="Centra el mapa a la meva posició"
        style={[styles.recenter, elevation(theme, 2), { bottom: (trip ? NAV_CLEARANCE + 8 + 86 : sheetH + 14), backgroundColor: theme.card, borderColor: theme.cardBorder, opacity: centering ? 0.5 : 1 }]}
        disabled={centering}
        onPress={async () => {
          setCentering(true);
          setLocateError(false);
          try {
            const fresh = await getDevicePosition();
            if (fresh) {
              useStore.getState().setLocation(fresh);
              setFollowTick((t) => t + 1);
            } else {
              // Sense fix nou NO recentrem: evitem el salt a una posició vella.
              setLocateError(true);
              setTimeout(() => setLocateError(false), 4000);
            }
          } finally {
            setCentering(false);
          }
        }}
      >
        <Text style={{ fontSize: 17, color: theme.accent }}>◎</Text>
      </Pressable>
      {locateError && (
        <View style={[styles.locateErr, { bottom: (trip ? NAV_CLEARANCE + 8 + 86 : sheetH + 14) + 50, backgroundColor: theme.card, borderColor: theme.warn }]}>
          <Text style={{ fontSize: 12, color: theme.text }}>No he pogut obtenir la teva posició</Text>
        </View>
      )}
      <View style={[styles.top, elevation(theme, 2), { backgroundColor: theme.bg, borderColor: theme.cardBorder }]} pointerEvents="box-none">
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.brand, { color: theme.text }]}>PumpDown</Text>
            <Text style={[styles.subl, { color: theme.textSoft }]} numberOfLines={1}>{subline}</Text>
          </View>
          <Pressable
            onPress={() => { hapticTap(); useStore.getState().refresh(true); }}
            disabled={loading}
            hitSlop={8}
            accessibilityLabel="Actualitza els preus"
            style={({ pressed }) => [styles.refreshBtn, { borderColor: theme.cardBorder, backgroundColor: theme.card, opacity: pressed ? 0.6 : 1 }]}
          >
            {loading ? <ActivityIndicator size="small" color={theme.accent} /> : <Text style={{ color: theme.accent, fontSize: 17, fontWeight: '800' }}>↻</Text>}
          </Pressable>
        </View>
        {offlineCached && (
          <View style={{ marginTop: 8, backgroundColor: theme.warnSoft, borderColor: theme.warn, borderWidth: 1, borderRadius: 12, paddingHorizontal: 11, paddingVertical: 7 }}>
            <Text style={{ color: theme.warn, fontSize: 11, fontWeight: '700' }}>
              {`Sense connexió. Preus baixats ${age}${dsTime ? ` · dades del Ministeri: ${dsTime.slice(0, -3)}` : ''}.`}
            </Text>
          </View>
        )}
        <View style={[styles.search, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
          <Magnifier color={theme.textSoft} />
          <TextInput
            style={[styles.searchInput, { color: theme.text }]}
            placeholder="Cerca municipi o adreça…"
            placeholderTextColor={theme.textSoft}
            value={manual}
            onChangeText={(t) => { setManual(t); setSearchMsg(null); if (!t) setResults(null); }}
            onSubmitEditing={doSearch}
            returnKeyType="search"
          />
          {searching ? (
            <ActivityIndicator size="small" color={theme.accent} />
          ) : manual.length > 0 ? (
            <Pressable onPress={clearSearch} hitSlop={10} accessibilityLabel="Esborra la cerca">
              <Text style={{ color: theme.textSoft, fontSize: 15, fontWeight: '700' }}>✕</Text>
            </Pressable>
          ) : null}
        </View>
        {resultsList}
        {searchMsg && (
          <FadeInView dy={-4} duration={160}>
            <Text style={{ color: theme.warn, fontSize: 12, fontWeight: '700', marginTop: 6 }}>{searchMsg}</Text>
          </FadeInView>
        )}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 8 }}>
          {COMMON_FUELS.map((f) => (
            <Chip key={f.id} theme={theme} label={f.short} on={f.id === fuel.id} onPress={() => { if (f.id !== fuel.id) { hapticTap(); useStore.getState().setFuel(f.id); } }} />
          ))}
        </ScrollView>
      </View>


      {trip ? (
        <FadeInView dy={30} duration={300} style={styles.tripWrap}><View style={[styles.tripPanel, elevation(theme, 3), { backgroundColor: theme.sheet, borderColor: theme.accentLine }]}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={{ color: theme.text, fontWeight: '800', fontSize: 15 }} numberOfLines={1}>
              {trip.toLabel}
            </Text>
            <Text style={{ color: theme.accent, fontWeight: '800', fontSize: 13 }}>
              {trip.distanceKm.toFixed(1).replace('.', ',')} km · ~{Math.round(trip.durationMin)} min
              <Text style={{ color: theme.textSoft, fontWeight: '600', fontSize: 10 }}>  estimació sense trànsit en directe</Text>
            </Text>
          </View>
          <Pressable
            style={[styles.tripBtn, { backgroundColor: theme.accent }]}
            onPress={() => {
              const url = `https://www.google.com/maps/dir/?api=1&origin=${trip.from.lat},${trip.from.lon}&destination=${trip.to.lat},${trip.to.lon}&travelmode=driving`;
              Linking.openURL(url).catch(() => {});
            }}
          >
            <Text style={{ color: theme.accentOn, fontWeight: '800', fontSize: 12.5 }}>Guia'm ↗</Text>
          </Pressable>
          <Pressable style={[styles.tripBtn, { borderWidth: 1, borderColor: theme.cardBorder }]} onPress={() => useStore.getState().setTrip(null)}>
            <Text style={{ color: theme.textSoft, fontWeight: '700', fontSize: 12 }}>Tanca</Text>
          </Pressable>
        </View></FadeInView>
      ) : (
      <Animated.View
        style={[
          styles.sheet,
          { transform: [{ translateY: dragY }] },
          sheetMode === 'full' && { maxHeight: '86%' },
          sheetMode === 'collapsed' && { maxHeight: undefined },
          { backgroundColor: theme.sheet, borderColor: theme.cardBorder },
          elevation(theme, 3),
        ]}
        {...sheetPan.panHandlers}
        onLayout={(e) => {
          // El full està ancorat a baix: la seva alçada diu on posar el botó de recentrar.
          const h = Math.round(e.nativeEvent.layout.height);
          sheetHRef.current = h;
          setSheetH(h);
        }}
      >
        <View>
          <Pressable
            onPress={() => {
              LayoutAnimation.configureNext(sheetSpring);
              hapticTap();
              setSheetMode((cur) => (cur === 'collapsed' ? 'peek' : 'collapsed'));
            }}
            hitSlop={8}
            accessibilityLabel={sheetMode === 'collapsed' ? 'Desplega el resum' : 'Replega el resum'}
          >
            <View style={[styles.grab, { backgroundColor: theme.textFaint, opacity: 0.45, alignSelf: 'center' }]} />
            {sheetMode === 'collapsed' && (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 2 }}>
                <Text style={{ color: theme.textSoft, fontSize: 13.5, fontWeight: '700', flex: 1 }} numberOfLines={1}>
                  {selected ? (
                    <>
                      <Text style={{ color: theme.text, fontWeight: '800' }}>{titleCase(selected.rotulo)}</Text>
                      {' · '}
                      <Text style={{ color: theme.accent, fontWeight: '800' }}>{fmt(selected.effectivePrice)} €</Text>
                      {` · ${haversineKm(location, selected).toFixed(1).replace('.', ',')} km`}
                    </>
                  ) : analysis?.cheapest ? (
                    <>
                      La més barata: <Text style={{ color: theme.accent, fontWeight: '800' }}>{fmt(analysis.cheapest.effectivePrice)} €</Text>
                      {` · ${titleCase(analysis.cheapest.rotulo)} · ${analysis.cheapest.distKm.toFixed(1).replace('.', ',')} km`}
                    </>
                  ) : loading ? (
                    'Baixant preus…'
                  ) : (
                    'Sense dades encara'
                  )}
                </Text>
                <Text style={{ color: theme.accent, fontSize: 12, fontWeight: '800' }}>{selected ? 'Fitxa ▲' : 'Desplega ▲'}</Text>
              </View>
            )}
          </Pressable>
        </View>
        {sheetMode !== 'collapsed' && (
          selected ? (
          <FadeInView key={selected.id} dy={18} duration={240} style={{ flexShrink: 1 }}>
            <StationDetail
              theme={theme}
              s={selected}
              distKm={haversineKm(location, selected)}
              onClose={() => openStation(null)}
              // a mitja alçada el full s'arrossega des de qualsevol punt; per desplaçar el contingut, puja'l a dalt de tot
              scrollEnabled={sheetMode === 'full'}
            />
          </FadeInView>
        ) : sheetMode === 'peek' ? (
          <View style={{ flexShrink: 1 }}>
            {analysis?.cheapest ? (
              <Pressable
                onPress={() => openStation(analysis.cheapest)}
                style={({ pressed }) => [
                  { opacity: pressed ? 0.85 : 1 },
                  styles.hero,
                  {
                    borderColor: theme.accentLine,
                    backgroundColor: theme.accentSoft,
                  },
                ]}
              >
                <View style={{ flex: 1 }}>
                  <Text style={[styles.heroTag, { color: theme.accent }]}>LA MÉS BARATA A PROP</Text>
                  <AnimatedNumber value={analysis.cheapest.effectivePrice} format={(n) => `${fmt(n)} €`} style={[styles.heroPrice, { color: theme.accent }]} />
                  <Text style={[styles.heroName, { color: theme.text }]} numberOfLines={1}>
                    {titleCase(analysis.cheapest.rotulo)} · {titleCase(analysis.cheapest.municipio)}
                  </Text>
                  <Text style={{ color: theme.textSoft, fontSize: 11, marginTop: 2 }} numberOfLines={3}>
                    {`${analysis.cheapest.distKm.toFixed(1).replace('.', ',')} km`}
                    {savingPerFill !== null && savingPerFill >= 2.5
                      ? ` · fins a ${savingPerFill.toFixed(2).replace('.', ',')} € menys per ${settings.fillLitres} L (vs. mitjana 8 km, només preu)`
                      : ''}
                  </Text>
                </View>
                <PressScale onPress={() => openStation(analysis.cheapest)} style={[styles.heroCta, { backgroundColor: theme.chipOn }]}>
                  <Text style={{ color: theme.accentOn, fontWeight: '800', fontSize: 13 }}>Veure</Text>
                </PressScale>
              </Pressable>
            ) : loading ? (
              <SkeletonRows theme={theme} n={2} />
            ) : (
              <View style={{ marginTop: 4 }}>
                <Text style={{ color: theme.textSoft, fontSize: 12 }}>
                  {error ?? 'No hi ha estacions amb preu per a aquest combustible en aquesta zona.'}
                </Text>
                {error && (
                  <PressScale
                    onPress={() => useStore.getState().refresh()}
                    style={{ marginTop: 8, alignSelf: 'flex-start', backgroundColor: theme.accent, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 8 }}
                  >
                    <Text style={{ color: theme.accentOn, fontWeight: '800', fontSize: 12 }}>Reintenta</Text>
                  </PressScale>
                )}
              </View>
            )}
            {top3.slice(1).map((s, i) => (
              <RankRow key={s.id} theme={theme} rank={i + 2} s={s} onPress={() => openStation(s)} />
            ))}
            {onShowList && (
              <Pressable onPress={onShowList} style={{ alignSelf: 'center', marginTop: 8 }}>
                <Text style={[styles.sectMore, { color: theme.accent }]}>Veure llista completa ›</Text>
              </Pressable>
            )}
          </View>
        ) : (
          <ScrollView showsVerticalScrollIndicator={false} style={{ flexShrink: 1 }}>
            {savingPerFill !== null && savingPerFill >= 2.5 && analysis?.cheapest && (
              <FadeInView>
                <View style={[styles.celebrate, { backgroundColor: theme.goldSoft, borderColor: 'transparent' }]}>
                  <Pulse min={1} max={1.18} period={1100}>
                    <Text style={{ fontSize: 22 }}>🪙</Text>
                  </Pulse>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: theme.text, fontWeight: '800', fontSize: 13.5 }}>
                      Estalvi estimat: fins a {savingPerFill.toFixed(2).replace('.', ',')} € per ompliment
                    </Text>
                    <Text style={{ color: theme.textSoft, fontSize: 11, marginTop: 1 }}>
                      {titleCase(analysis.cheapest.rotulo)} vs. mitjana dels 8 km · {fillLitres} L · només preu, sense comptar el desplaçament
                    </Text>
                  </View>
                </View>
              </FadeInView>
            )}
            <View style={styles.kpis}>
              {analysis?.cheapest ? (
                <Kpi
                  theme={theme}
                  label={`LA + BARATA ${NEAR_KM} KM`}
                  value={`${fmt(analysis.cheapest.effectivePrice)} €`}
                  sub={`${titleCase(analysis.cheapest.rotulo)} · ${analysis.cheapest.distKm.toFixed(1).replace('.', ',')} km`}
                  valueColor={theme.accent}
                />
              ) : (
                <Kpi theme={theme} label={`LA + BARATA ${NEAR_KM} KM`} value="—" sub={loading ? 'Baixant preus…' : 'Sense dades'} />
              )}
              {analysis?.avg != null ? (
                <Kpi
                  theme={theme}
                  delay={90}
                  label="MITJANA ZONA"
                  value={`${fmt(analysis.avg)} €`}
                  sub={saving !== null && saving > 0.001 ? `diferència −${fmt(saving)} €/l` : 'preu mitjà dels 8 km'}
                />
              ) : (
                <Kpi theme={theme} label="MITJANA ZONA" value="—" sub="Sense dades" />
              )}
              {dk && dkProgram ? (
                <Kpi
                  theme={theme}
                  delay={180}
                  label={`AMB ${dkProgram.toUpperCase()}`}
                  value={`${fmt(dk.effectivePrice)} €`}
                  sub={`${titleCase(dk.rotulo)} · pagues ara${dk.saldoCts > 0 ? ` · +${dk.saldoCts} c/l saldo` : ''}`}
                  valueColor={theme.gold}
                />
              ) : widerBetter ? (
                <Kpi
                  theme={theme}
                  label={`MILLOR · ${settings.radiusKm} KM`}
                  value={`${fmt(widerBetter.effectivePrice)} €`}
                  sub={`${titleCase(widerBetter.rotulo)} · ${widerBetter.distKm.toFixed(1).replace('.', ',')} km`}
                />
              ) : (
                <Kpi theme={theme} label="DESCOMPTE" value="—" sub="Afegeix programes a Ajustos" />
              )}
            </View>

            <View style={styles.sect}>
              <Text style={[styles.sectTitle, { color: theme.text }]}>Rànquing a prop teu</Text>
              {onShowList && (
                <Pressable onPress={onShowList}>
                  <Text style={[styles.sectMore, { color: theme.accent }]}>Veure llista completa ›</Text>
                </Pressable>
              )}
            </View>
            {top3.length > 0 ? (
              top3.map((s, i) => <RankRow key={s.id} theme={theme} rank={i + 1} s={s} onPress={() => openStation(s)} />)
            ) : loading ? (
              <SkeletonRows theme={theme} n={3} />
            ) : (
              <View style={{ marginTop: 4 }}>
                <Text style={{ color: theme.textSoft, fontSize: 12 }}>
                  {error ?? 'No hi ha estacions amb preu per a aquest combustible en aquesta zona.'}
                </Text>
                {error && (
                  <PressScale onPress={() => useStore.getState().refresh()} style={{ marginTop: 8, alignSelf: 'flex-start', backgroundColor: theme.accent, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 8 }}>
                    <Text style={{ color: theme.accentOn, fontWeight: '800', fontSize: 12 }}>Reintenta</Text>
                  </PressScale>
                )}
              </View>
            )}

            {analysis && analysis.suggestions.length > 0 && (
              <View
                style={[
                  styles.sug,
                  {
                    backgroundColor: theme.surfaceAlt,
                    borderColor: 'transparent',
                  },
                ]}
              >
                <Text style={[styles.sugTitle, { color: theme.text }]}>Comparativa indicativa</Text>
                {analysis.suggestions.slice(0, 1).map((g) => (
                  <Pressable key={g.station.id} onPress={() => openStation(g.station)}>
                    <Text style={[styles.sugBody, { color: theme.textSoft }]}>
                      Omplint {settings.fillLitres} l a {titleCase(g.station.rotulo)}: estalvi net estimat{' '}
                      <Text style={{ color: theme.accent, fontWeight: '800' }}>~{g.netSaving.toFixed(2).replace('.', ',')} €</Text>
                      {g.kind === 'ruta' ? ` (a la ruta ${g.routeName})` : ''}. Són {g.grossSaving.toFixed(2).replace('.', ',')} € menys que el preu
                      mitjà de 8 km, menys ~{g.detourCost.toFixed(2).replace('.', ',')} € dels ~{Math.round(g.extraKm)} km extra (estimació amb
                      {settings.consumptionL100 === 7 ? ' consum per defecte' : ` ${String(settings.consumptionL100).replace('.', ',')} l/100 km`}).
                    </Text>
                  </Pressable>
                ))}
              </View>
            )}

            {dsTime && (
              <Text style={{ color: theme.textSoft, fontSize: 10, marginTop: 10 }}>
                Preus oficials del Ministeri · dades del {dsTime}
                {active.length > 0 ? ' · amb els teus descomptes aplicats' : ''}
              </Text>
            )}
          </ScrollView>
        ))}
      </Animated.View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  tripWrap: { position: 'absolute', left: 12, right: 12, bottom: NAV_CLEARANCE + 8, zIndex: 25 },
  tripPanel: {
    borderRadius: 20, borderWidth: 1,
    paddingHorizontal: 14, paddingVertical: 12, flexDirection: 'row', alignItems: 'center', gap: 10,
  },
  tripBtn: { borderRadius: 12, paddingHorizontal: 12, paddingVertical: 9 },
  locateErr: { position: 'absolute', right: 14, borderWidth: 1, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6 },
  recenter: {
    position: 'absolute', right: 14, width: 42, height: 42, borderRadius: 21,
    borderWidth: 1, alignItems: 'center', justifyContent: 'center', zIndex: 30,
  },
  top: { position: 'absolute', top: 0, left: 0, right: 0, paddingTop: 12, paddingHorizontal: 16, paddingBottom: 12, zIndex: 40, borderBottomLeftRadius: 24, borderBottomRightRadius: 24, borderBottomWidth: StyleSheet.hairlineWidth },
  brand: { fontSize: 22, fontWeight: '800', letterSpacing: -0.5 },
  subl: { fontSize: 11, fontWeight: '600', letterSpacing: 1.2, textTransform: 'uppercase', marginTop: 2 },
  search: {
    marginTop: 10,
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 5,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  searchInput: { flex: 1, fontSize: 13.5, paddingVertical: 7 },
  sheet: {
    position: 'absolute', left: 0, right: 0, bottom: 0, maxHeight: '64%', zIndex: 20, elevation: 20,
    borderTopLeftRadius: 28, borderTopRightRadius: 28, borderTopWidth: StyleSheet.hairlineWidth,
    padding: 16, paddingBottom: NAV_CLEARANCE + 10, paddingTop: 8,
  },
  grab: { width: 44, height: 5, borderRadius: 3, alignSelf: 'center', marginTop: 4, marginBottom: 14 },
  hero: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, borderRadius: 20, paddingHorizontal: 16, paddingVertical: 14, marginBottom: 8 },
  heroTag: { fontSize: 10.5, fontWeight: '800', letterSpacing: 0.8 },
  heroPrice: { fontSize: 32, fontWeight: '800', marginTop: 2, letterSpacing: -0.8 },
  heroName: { fontSize: 14, fontWeight: '800', marginTop: 1 },
  heroCta: { borderRadius: 14, paddingHorizontal: 18, paddingVertical: 11 },
  kpis: { flexDirection: 'row', gap: 8 },
  celebrate: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderRadius: 16, paddingHorizontal: 12, paddingVertical: 10, marginBottom: 8 },
  kpi: { flex: 1, borderWidth: 0, borderRadius: 16, paddingHorizontal: 11, paddingVertical: 10 },
  kpiLabel: { fontSize: 9.5, fontWeight: '700', letterSpacing: 0.4 },
  kpiValue: { fontSize: 16, fontWeight: '800', marginTop: 3 },
  kpiSub: { fontSize: 10.5, marginTop: 2 },
  sect: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginTop: 13, marginBottom: 7 },
  sectTitle: { fontSize: 13, fontWeight: '700' },
  sectMore: { fontSize: 12, fontWeight: '600' },
  row: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    borderRadius: 16, paddingHorizontal: 13, paddingVertical: 11, marginBottom: 7,
  },
  rank: { fontSize: 12, fontWeight: '800', width: 14, textAlign: 'center' },
  rowName: { fontSize: 13.5, fontWeight: '700' },
  rowDetail: { fontSize: 11, marginTop: 1 },
  rowPrice: { fontSize: 15, fontWeight: '800' },
  rowOld: { fontSize: 10, textDecorationLine: 'line-through' },
  sug: { borderWidth: 1, borderRadius: 16, paddingHorizontal: 12, paddingVertical: 10, marginTop: 3 },
  sugTitle: { fontSize: 12.5, fontWeight: '700' },
  sugBody: { fontSize: 11.5, marginTop: 3, lineHeight: 16.5 },
  results: { marginTop: 6, borderWidth: 1, borderRadius: 14, overflow: 'hidden' },
  resultRow: { paddingHorizontal: 14, paddingVertical: 10 },
  refreshBtn: { width: 38, height: 38, borderRadius: 19, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  retryBtn: { marginTop: 6, borderRadius: 14, paddingHorizontal: 18, paddingVertical: 12 },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 10 },
  emptyTitle: { fontSize: 22, fontWeight: '800' },
  emptyText: { fontSize: 13, textAlign: 'center' },
  input: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 10, width: '100%', fontSize: 15, marginTop: 8 },
});
