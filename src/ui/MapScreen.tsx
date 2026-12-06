import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, ScrollView, StyleSheet, Pressable, TextInput, ActivityIndicator, Linking, PanResponder, Platform, Vibration, Keyboard, Animated, Easing } from 'react-native';
import { useStore, stationsFor, currentFuel, datasetTimeFor, fetchedAtFor, activeDiscounts, provincesFor } from '../state/store';
import { localAverage, stationsAlongRoute, withDistance } from '../data/analysis';
import { applyDiscountsAll, applyDiscounts, type PricedStation } from '../data/discounts';
import { bestStops } from '../data/suggestions';
import { COMMON_FUELS } from '../data/fuelCatalog';
import { searchPlace, type GeocodeResult } from '../data/geocode';
import { useBackLayer } from './useBackLayer';
import { Icon } from './icons';
import { NeedNowSheet } from './NeedNow';
import { ZoneBestDayCard } from './ZoneBestDay';
import { buildSnapshot, saveSnapshot } from '../widget/snapshot';
import { getDevicePosition } from './useLocation';
import { haversineKm, distToPolylineKm } from '../data/geo';
import { PriceMap } from './PriceMap';
import { FadeInView, PressScale, Pulse } from './motion';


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
  const { location, locationLabel, locationApproximate, settings, routes, favorites, loading, error, datasets, discounts, sourceChecks } = useStore();
  const active = useMemo(() => activeDiscounts(discounts, sourceChecks), [discounts, sourceChecks]);
  const fuel = currentFuel(settings);
  const stations = useMemo(() => stationsFor(datasets, fuel.id, !!settings.showRestricted), [datasets, fuel.id, settings.showRestricted]);
  const dsTime = useMemo(() => datasetTimeFor(datasets, fuel.id), [datasets, fuel.id]);
  const fetchedAt = useMemo(() => fetchedAtFor(datasets, fuel.id), [datasets, fuel.id]);
  const [manual, setManual] = useState('');
  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState<GeocodeResult[] | null>(null);
  const [searchMsg, setSearchMsg] = useState<string | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [selected, setSelected] = useState<PricedStation | null>(null);
  const [followTick, setFollowTick] = useState(0);
  const [followZoom, setFollowZoom] = useState(15.2);
  const [needNow, setNeedNow] = useState(false);
  const pricedAll = useMemo(() => applyDiscountsAll(stations, active), [stations, active]);
  // Resum per al widget de la pantalla d'inici (es desa quan canvien els preus o la posició)
  useEffect(() => {
    if (!location || !stations.length || !fetchedAt || locationLabel) return; // només la ubicació real, no un lloc cercat
    const t = setTimeout(() => {
      void saveSnapshot(
        buildSnapshot({
          stations,
          loc: location,
          fuelId: fuel.id,
          fuelShort: fuel.short,
          provinces: provincesFor(location),
          favorites,
          updatedAt: fetchedAt,
        }),
      );
    }, 800);
    return () => clearTimeout(t);
  }, [stations, location, fuel.id, fetchedAt, favorites, locationLabel]); // eslint-disable-line react-hooks/exhaustive-deps
  // municipi de l'estació més propera (per al «millor dia per omplir» de la zona)
  const nearestMun = useMemo(() => {
    if (!location || !stations.length) return null;
    let best: (typeof stations)[number] | null = null;
    let bd = Infinity;
    for (const st of stations) {
      const d = haversineKm(location, st);
      if (d < bd && st.idMunicipio) {
        bd = d;
        best = st;
      }
    }
    return best && bd < 15 ? { id: best.idMunicipio, name: best.municipio } : null;
  }, [location, stations]);
  const [centering, setCentering] = useState(false);
  const [locateError, setLocateError] = useState(false);
  type SheetMode = 'collapsed' | 'peek' | 'full';
  const [sheetMode, setSheetMode] = useState<SheetMode>('peek');
  const sheetModeRef = useRef<SheetMode>('peek');
  sheetModeRef.current = sheetMode;
  // ---- Full inferior: alçada FIXA i posició amb translateY (animada al fil natiu) ----
  // Mai no es canvia l'alçada del full (això feia salts): només es desplaça. Els tres estats són
  // tres posicions: replegat (només la capçalera), mig (resum o fitxa) i a dalt (tot, amb scroll).
  const [screenH, setScreenH] = useState(0);
  const [topH, setTopH] = useState(150);
  const [peekContentH, setPeekContentH] = useState(70);
  // a dalt de tot, el full queda just sota la capçalera (cerca i combustibles sempre visibles)
  const SH = Math.round(Math.max(screenH, 500) - topH - 8);
  const COLLAPSED_VIS = 64 + NAV_CLEARANCE + 6;
  // Mitja alçada compacta: només la targeta de la més barata (o el cap de la fitxa) i molt de mapa a sobre.
  const peekVis = Math.round(
    Math.min(Math.max(screenH, 500) * 0.5, Math.max(COLLAPSED_VIS + 40, (selected ? 272 : peekContentH + 36) + NAV_CLEARANCE + 6)),
  );
  const snapY = { full: 0, peek: SH - peekVis, collapsed: SH - COLLAPSED_VIS };
  const snapRef = useRef(snapY);
  snapRef.current = snapY;
  const sheetY = useRef(new Animated.Value(10000)).current;
  const curY = useRef(10000);
  const dragging = useRef(false);
  const lastDragEnd = useRef(0); // un arrossegament no ha d'acabar obrint la targeta que hi havia sota el dit
  const startY = useRef(0);
  useEffect(() => {
    const id = sheetY.addListener(({ value }) => (curY.current = value));
    return () => sheetY.removeListener(id);
  }, [sheetY]);
  const firstPlace = useRef(true);
  // Quan canvia l'estat (o la mida del contingut), el full llisca amb molla fins a la seva posició.
  useEffect(() => {
    if (!screenH || dragging.current) return;
    const to = snapY[sheetMode];
    if (firstPlace.current) {
      firstPlace.current = false;
      sheetY.setValue(SH);
      Animated.spring(sheetY, { toValue: to, useNativeDriver: true, damping: 22, stiffness: 190, mass: 0.9 }).start();
      return;
    }
    Animated.spring(sheetY, { toValue: to, useNativeDriver: true, damping: 24, stiffness: 230, mass: 0.9 }).start();
  }, [sheetMode, snapY.peek, snapY.collapsed, screenH]); // eslint-disable-line react-hooks/exhaustive-deps

  const sheetPan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dy) > 7 && Math.abs(g.dy) > Math.abs(g.dx) * 1.2,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        dragging.current = true;
        sheetY.stopAnimation();
        startY.current = curY.current;
      },
      onPanResponderMove: (_, g) => {
        const { full, collapsed } = snapRef.current;
        let y = startY.current + g.dy;
        // resistència elàstica passats els límits
        if (y < full) y = full - Math.pow(full - y, 0.7);
        if (y > collapsed) y = collapsed + Math.pow(y - collapsed, 0.7);
        sheetY.setValue(y);
      },
      onPanResponderRelease: (_, g) => {
        dragging.current = false;
        lastDragEnd.current = Date.now();
        const snaps = snapRef.current;
        // projecció amb la velocitat: un gest ràpid arriba més lluny
        const projected = curY.current + g.vy * 160;
        const order: SheetMode[] = ['full', 'peek', 'collapsed'];
        let best: SheetMode = 'peek';
        let bestD = Infinity;
        for (const m of order) {
          const d = Math.abs(snaps[m] - projected);
          if (d < bestD) {
            bestD = d;
            best = m;
          }
        }
        if (best !== sheetModeRef.current) hapticTap();
        Animated.spring(sheetY, { toValue: snaps[best], velocity: g.vy, useNativeDriver: true, damping: 24, stiffness: 230, mass: 0.9 }).start();
        setSheetMode(best);
      },
      onPanResponderTerminate: () => {
        dragging.current = false;
        Animated.spring(sheetY, { toValue: snapRef.current[sheetModeRef.current], useNativeDriver: true, damping: 24, stiffness: 230 }).start();
      },
    }),
  ).current;
  const toggleSheet = () => {
    hapticTap();
    setSheetMode((m) => (m === 'collapsed' ? 'peek' : 'collapsed'));
  };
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
  useBackLayer(visible && searchOpen, () => closeSearch());
  useBackLayer(visible && (!!selected || !!trip || sheetMode === 'full'), () => {
    if (selected) openStation(null);
    else if (trip) useStore.getState().setTrip(null);
    else setSheetMode('peek');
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
    // Amb un trajecte actiu, el mapa queda net: només la benzinera de destí i, com a molt, 3 del camí
    // (a <400 m del traçat) que siguin més barates que la de destí.
    let mapSrc = inRadius;
    if (trip && trip.geometry.length > 1) {
      const dest =
        pricedD.find((s) => s.id === trip.toId) ??
        pricedD.reduce<(typeof pricedD)[number] | null>((b, s) => (haversineKm(s, trip.to) < 0.05 && (!b || haversineKm(s, trip.to) < haversineKm(b, trip.to)) ? s : b), null);
      const along = pricedD
        .filter((s) => s.id !== dest?.id && (!dest || s.effectivePrice < dest.effectivePrice - 0.005) && distToPolylineKm(s, trip.geometry) <= 0.4)
        .sort((x, y) => x.effectivePrice - y.effectivePrice)
        .slice(0, 3);
      mapSrc = dest ? [dest, ...along] : along;
    }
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

  const [focus, setFocus] = useState<{ lat: number; lon: number; tick: number } | null>(null);
  const openStation = (st: PricedStation | null) => {
    if (st && Date.now() - lastDragEnd.current < 350) return;
    setSelected(st);
    // tancar la fitxa torna al resum a mitja alçada (no et deixa amb el rànquing a pantalla completa)
    if (!st) setSheetMode('peek');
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
    setManual('');
    setSearchOpen(false);
    useStore.getState().setLocation({ lat: r.lat, lon: r.lon }, label);
    setFollowZoom(13.2);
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

  const recenterGps = async () => {
    setCentering(true);
    setLocateError(false);
    try {
      const fresh = await getDevicePosition();
      if (fresh) {
        hapticTap();
        useStore.getState().setLocation(fresh);
        setFollowZoom(15.5); // zoom de carrer on ets
        setFollowTick((t) => t + 1);
      } else {
        // Sense fix nou NO recentrem: evitem el salt a una posició vella.
        setLocateError(true);
        setTimeout(() => setLocateError(false), 4000);
      }
    } finally {
      setCentering(false);
    }
  };

  const clearSearch = () => {
    setManual('');
    setResults(null);
    setSearchMsg(null);
  };
  const closeSearch = () => {
    Keyboard.dismiss();
    setSearchOpen(false);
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

  const top3 = analysis?.near.slice(0, 3) ?? [];
  const dk = analysis?.discounted ?? null;
  const dkProgram = dk?.applied[0]?.program?.replace(/\s*\(.*\)\s*/g, '') ?? null;

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }} onLayout={(e) => setScreenH(Math.round(e.nativeEvent.layout.height))}>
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
        followZoom={followZoom}
        viewPadding={{ top: topH + 8, bottom: trip ? NAV_CLEARANCE + 100 : Math.max(0, SH - snapY[sheetMode]) }}
        onSelectStation={(s) => {
          if (trip) useStore.getState().setTrip(null);
          hapticTap();
          // Les estacions del mapa porten el preu EFECTIU com a `price`: partim de l'original
          // per no aplicar el descompte dues vegades.
          const orig = stations.find((x) => x.id === s.id) ?? s;
          openStation(applyDiscounts(orig, active));
        }}
      />
      {/* Capçalera flotant i compacta: combustibles + cerca + actualitzar. El buscador s'obre amb la lupa. */}
      <View
        style={[styles.top, elevation(theme, 2), { backgroundColor: theme.dark ? 'rgba(15,23,38,0.96)' : 'rgba(255,255,255,0.97)', borderColor: theme.cardBorder }]}
        pointerEvents="box-none"
        onLayout={(e) => {
          // només la mida base (sense desplegable de resultats) fixa on s'atura el full
          if (!results && !searchMsg && !searchOpen) setTopH(Math.round(e.nativeEvent.layout.height));
        }}
      >
        {searchOpen ? (
          <FadeInView key="search" dy={0} duration={180}>
            <View style={styles.topRow}>
              <Pressable onPress={closeSearch} hitSlop={10} accessibilityLabel="Tanca la cerca" style={({ pressed }) => [styles.iconBtn, { opacity: pressed ? 0.6 : 1 }]}>
                <Icon name="back" size={22} color={theme.text} />
              </Pressable>
              <TextInput
                autoFocus
                style={[styles.searchInput, { color: theme.text }]}
                placeholder="Cerca municipi o adreça…"
                placeholderTextColor={theme.textSoft}
                value={manual}
                onChangeText={(t) => { setManual(t); setSearchMsg(null); if (!t) setResults(null); }}
                onSubmitEditing={doSearch}
                returnKeyType="search"
              />
              {searching ? (
                <ActivityIndicator size="small" color={theme.accent} style={{ marginRight: 8 }} />
              ) : manual.length > 0 ? (
                <Pressable onPress={clearSearch} hitSlop={10} accessibilityLabel="Esborra la cerca" style={styles.iconBtn}>
                  <Icon name="close" size={18} color={theme.textSoft} />
                </Pressable>
              ) : null}
            </View>
          </FadeInView>
        ) : (
          <FadeInView key="chips" dy={0} duration={180}>
            <View style={styles.topRow}>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flex: 1 }} contentContainerStyle={{ paddingLeft: 2, paddingRight: 6, alignItems: 'center' }}>
                {COMMON_FUELS.map((f) => (
                  <Chip key={f.id} theme={theme} compact label={f.short} on={f.id === fuel.id} onPress={() => { if (f.id !== fuel.id) { hapticTap(); useStore.getState().setFuel(f.id); } }} />
                ))}
              </ScrollView>
              <Pressable onPress={() => setSearchOpen(true)} hitSlop={6} accessibilityLabel="Cerca un lloc" style={({ pressed }) => [styles.iconBtn, { backgroundColor: theme.surfaceAlt, opacity: pressed ? 0.6 : 1, transform: [{ scale: pressed ? 0.9 : 1 }] }]}>
                <Icon name="search" size={19} color={theme.text} />
              </Pressable>
              <Pressable
                onPress={() => { hapticTap(); useStore.getState().refresh(true); }}
                disabled={loading}
                hitSlop={6}
                accessibilityLabel="Actualitza els preus"
                style={({ pressed }) => [styles.iconBtn, { backgroundColor: theme.surfaceAlt, marginLeft: 6, opacity: pressed ? 0.6 : 1, transform: [{ scale: pressed ? 0.9 : 1 }] }]}
              >
                {loading ? <ActivityIndicator size="small" color={theme.accent} /> : <Icon name="refresh" size={19} color={theme.accent} />}
              </Pressable>
            </View>
          </FadeInView>
        )}
        {offlineCached && (
          <Pressable
            onPress={() => useStore.getState().refresh(true)}
            accessibilityLabel="Torna a provar d'actualitzar els preus"
            style={({ pressed }) => ({ marginTop: 8, backgroundColor: theme.warnSoft, borderColor: theme.warn, borderWidth: 1, borderRadius: 12, paddingHorizontal: 11, paddingVertical: 7, opacity: pressed ? 0.7 : 1 })}
          >
            <Text style={{ color: theme.warn, fontSize: 11.5, fontWeight: '700' }}>
              {`No s'han pogut actualitzar els preus. Mostrant els baixats ${age}${dsTime ? ` · dades del Ministeri: ${dsTime.slice(0, -3)}` : ''}.`}
            </Text>
            <Text style={{ color: theme.warn, fontSize: 11, fontWeight: '800', marginTop: 2 }}>Toca per tornar-ho a provar</Text>
          </Pressable>
        )}
        {!searchOpen && locationLabel && (
          <FadeInView dy={-4} duration={200}>
            <Pressable
              onPress={recenterGps}
              accessibilityLabel="Torna a la meva ubicació"
              style={({ pressed }) => [styles.placeChip, { backgroundColor: theme.accentSoft, borderColor: theme.accentLine, opacity: pressed ? 0.7 : 1 }]}
            >
              <Text style={{ color: theme.text, fontSize: 12.5, fontWeight: '700' }} numberOfLines={1}>
                Mostrant <Text style={{ color: theme.accent }}>{titleCase(locationLabel)}</Text>
              </Text>
              <Icon name="close" size={14} color={theme.textSoft} />
            </Pressable>
          </FadeInView>
        )}
        {searchOpen && resultsList}
        {searchOpen && searchMsg && (
          <FadeInView dy={-4} duration={160}>
            <Text style={{ color: theme.warn, fontSize: 12.5, fontWeight: '700', marginTop: 8, marginHorizontal: 4 }}>{searchMsg}</Text>
          </FadeInView>
        )}
      </View>

      {/* «Necessito benzina ja»: botó a l'esquerra, enganxat al full com el de recentrar */}
      {!trip && (
        <Animated.View
          pointerEvents="box-none"
          style={[
            styles.needWrap,
            {
              bottom: SH + 12,
              opacity: sheetY.interpolate({ inputRange: [0, Math.max(1, snapY.peek * 0.5)], outputRange: [0, 1], extrapolate: 'clamp' }),
              transform: [{ translateY: sheetY }],
            },
          ]}
        >
          <Pressable
            onPress={() => { hapticTap(); setNeedNow(true); }}
            accessibilityLabel="Necessito benzina ja"
            style={({ pressed }) => [styles.needBtn, elevation(theme, 2), { backgroundColor: theme.card, borderColor: theme.cardBorder, transform: [{ scale: pressed ? 0.94 : 1 }] }]}
          >
            <View style={[styles.needDot, { backgroundColor: theme.warn }]}>
              <Icon name="pump" size={15} color={theme.dark ? '#1a1205' : '#ffffff'} />
            </View>
            <Text style={{ color: theme.text, fontSize: 13, fontWeight: '800' }}>Benzina ja</Text>
          </Pressable>
        </Animated.View>
      )}
      {/* Botó de recentrar: es mou enganxat a la part de dalt del full (mateix translateY) */}
      <Animated.View
        pointerEvents="box-none"
        style={[
          styles.recenterWrap,
          trip
            ? { bottom: NAV_CLEARANCE + 8 + 86 }
            : {
                bottom: SH + 12,
                opacity: sheetY.interpolate({ inputRange: [0, Math.max(1, snapY.peek * 0.5)], outputRange: [0, 1], extrapolate: 'clamp' }),
                transform: [{ translateY: sheetY }],
              },
        ]}
      >
      <Pressable
        accessibilityLabel="Centra el mapa a la meva posició"
        style={({ pressed }) => [styles.recenterBtn, elevation(theme, 2), { backgroundColor: theme.card, borderColor: theme.cardBorder, opacity: centering ? 0.5 : 1, transform: [{ scale: pressed ? 0.9 : 1 }] }]}
        disabled={centering}
        onPress={recenterGps}
      >
        {centering ? <ActivityIndicator size="small" color={theme.accent} /> : <Icon name="locate" size={22} color={theme.accent} />}
      </Pressable>
      {locateError && (
        <View style={[styles.locateErr, { backgroundColor: theme.card, borderColor: theme.warn }]}>
          <Text style={{ fontSize: 12, color: theme.text }}>No he pogut obtenir la teva posició</Text>
        </View>
      )}
      </Animated.View>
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
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}><Icon name="nav" size={15} color={theme.accentOn} accent={theme.accentOn} /><Text style={{ color: theme.accentOn, fontWeight: '800', fontSize: 12.5 }}>Guia'm</Text></View>
          </Pressable>
          <Pressable style={[styles.tripBtn, { borderWidth: 1, borderColor: theme.cardBorder }]} onPress={() => useStore.getState().setTrip(null)}>
            <Icon name="close" size={16} color={theme.textSoft} />
          </Pressable>
        </View></FadeInView>
      ) : (
      <Animated.View
        style={[
          styles.sheet,
          { height: SH, backgroundColor: theme.sheet, borderColor: theme.cardBorder, transform: [{ translateY: sheetY }] },
          elevation(theme, 3),
        ]}
        {...sheetPan.panHandlers}
      >
        {/* Capçalera: sempre visible; la línia de resum només es veu (fos) quan el full és replegat */}
        <Pressable onPress={toggleSheet} hitSlop={6} accessibilityLabel={sheetMode === 'collapsed' ? 'Desplega el resum' : 'Replega el resum'} style={styles.sheetHead}>
          <View style={[styles.grab, { backgroundColor: theme.textFaint, opacity: 0.45 }]} />
        </Pressable>
        <Animated.View
          pointerEvents={sheetMode === 'collapsed' ? 'auto' : 'none'}
          style={[
            styles.summary,
            { opacity: sheetY.interpolate({ inputRange: [snapY.peek, snapY.collapsed], outputRange: [0, 1], extrapolate: 'clamp' }) },
          ]}
        >
          <Pressable onPress={toggleSheet} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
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
            <Icon name="chevronUp" size={18} color={theme.accent} />
          </Pressable>
        </Animated.View>
        <Animated.View
          pointerEvents={sheetMode === 'collapsed' ? 'none' : 'auto'}
          style={{ flex: 1, opacity: sheetY.interpolate({ inputRange: [snapY.peek, snapY.collapsed], outputRange: [1, 0], extrapolate: 'clamp' }) }}
        >
          {selected ? (
            <FadeInView key={selected.id} dy={14} duration={240} style={{ flex: 1 }}>
              <StationDetail
                theme={theme}
                s={selected}
                distKm={haversineKm(location, selected)}
                onClose={() => openStation(null)}
                // a mitja alçada el full s'arrossega des de qualsevol punt; a dalt de tot, el contingut fa scroll
                scrollEnabled={sheetMode === 'full'}
                bottomPad={NAV_CLEARANCE + 16}
              />
            </FadeInView>
          ) : (
            <ScrollView
              showsVerticalScrollIndicator={false}
              scrollEnabled={sheetMode === 'full'}
              bounces={false}
              overScrollMode="never"
              contentContainerStyle={{ paddingBottom: NAV_CLEARANCE + 16 }}
            >
          <View onLayout={(e) => setPeekContentH(Math.round(e.nativeEvent.layout.height))}>
            {analysis?.cheapest ? (
              <Pressable
                onPress={() => openStation(analysis.cheapest)}
                accessibilityRole="button"
                style={({ pressed }) => [styles.hero, { borderColor: theme.accentLine, backgroundColor: theme.accentSoft, opacity: pressed ? 0.85 : 1, transform: [{ scale: pressed ? 0.985 : 1 }] }]}
              >
                <View style={[styles.heroIcon, { backgroundColor: theme.accent }]}>
                  <Icon name="pump" size={20} color={theme.accentOn} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.heroTag, { color: theme.accent }]} numberOfLines={1}>LA MÉS BARATA A PROP</Text>
                  <Text style={[styles.heroName, { color: theme.text }]} numberOfLines={1}>
                    {titleCase(analysis.cheapest.rotulo)}
                    <Text style={{ color: theme.textSoft, fontWeight: '600' }}>{` · ${analysis.cheapest.distKm.toFixed(1).replace('.', ',')} km`}</Text>
                  </Text>
                  <Text style={{ color: theme.textSoft, fontSize: 11.5, marginTop: 1 }} numberOfLines={1}>
                    {savingPerFill !== null && savingPerFill >= 1
                      ? `Estalvies ~${savingPerFill.toFixed(2).replace('.', ',')} € per ${settings.fillLitres} L`
                      : `${titleCase(analysis.cheapest.municipio)}`}
                    {age ? ` · ${age}` : ''}
                  </Text>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <AnimatedNumber value={analysis.cheapest.effectivePrice} format={(n) => fmt(n)} style={[styles.heroPrice, { color: theme.accent }]} />
                  <Text style={{ color: theme.textSoft, fontSize: 11, fontWeight: '700', marginTop: -2 }}>€/l</Text>
                </View>
              </Pressable>
            ) : loading ? (
              <SkeletonRows theme={theme} n={1} />
            ) : (
              <View style={{ paddingVertical: 6 }}>
                <Text style={{ color: theme.textSoft, fontSize: 13 }} numberOfLines={2}>
                  {error ?? 'No hi ha estacions amb preu per a aquest combustible en aquesta zona.'}
                </Text>
                {error && (
                  <PressScale
                    onPress={() => useStore.getState().refresh(true)}
                    style={{ marginTop: 8, alignSelf: 'flex-start', backgroundColor: theme.accent, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 8 }}
                  >
                    <Text style={{ color: theme.accentOn, fontWeight: '800', fontSize: 12.5 }}>Reintenta</Text>
                  </PressScale>
                )}
              </View>
            )}
          </View>

            {/* A partir d'aquí només es veu lliscant el full cap amunt (es fon a mitja alçada) */}
            <Animated.View
              style={{
                opacity: sheetY.interpolate({
                  inputRange: [snapY.full + (snapY.peek - snapY.full) * 0.55, Math.max(snapY.full + 1, snapY.peek - 4)],
                  outputRange: [1, 0],
                  extrapolate: 'clamp',
                }),
              }}
            >
            <View style={styles.sect}>
              <Text style={[styles.sectTitle, { color: theme.text }]}>Rànquing a prop teu</Text>
              {onShowList && (
                <Pressable onPress={onShowList} hitSlop={8}>
                  <Text style={[styles.sectMore, { color: theme.accent }]}>Llista completa ›</Text>
                </Pressable>
              )}
            </View>
            {top3.slice(1).map((s, i) => (
              <RankRow key={s.id} theme={theme} rank={i + 2} s={s} onPress={() => openStation(s)} />
            ))}
            <View style={[styles.kpis, { marginTop: 14 }]}>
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

            {nearestMun && <ZoneBestDayCard key={`${nearestMun.id}:${fuel.id}`} theme={theme} idMunicipio={nearestMun.id} municipio={nearestMun.name} fuel={fuel} />}

            {analysis && analysis.near.length > 3 && (
              <>
                <View style={styles.sect}>
                  <Text style={[styles.sectTitle, { color: theme.text }]}>Més opcions</Text>
                </View>
                {analysis.near.slice(3, 6).map((s, i) => (
                  <RankRow key={s.id} theme={theme} rank={i + 4} s={s} onPress={() => openStation(s)} />
                ))}
              </>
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
            </Animated.View>
            </ScrollView>
          )}
        </Animated.View>
      </Animated.View>
      )}
      {needNow && location && (
        <NeedNowSheet
          theme={theme}
          stations={pricedAll}
          fallbackLoc={location}
          litres={settings.fillLitres}
          consumption={settings.consumptionL100}
          onClose={() => setNeedNow(false)}
          onOpen={(st) => {
            setNeedNow(false);
            openStation(st);
          }}
        />
      )}
      {/* Franja opaca darrere la barra inferior: el contingut del full mai es veu pels costats de la barra */}
      {!trip && <View pointerEvents="none" style={[styles.navMask, { backgroundColor: theme.sheet }]} />}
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
  locateErr: { position: 'absolute', right: 0, bottom: 54, borderWidth: 1, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 6 },
  needWrap: { position: 'absolute', left: 14, zIndex: 30 },
  needBtn: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 46, borderRadius: 23, borderWidth: 1, paddingLeft: 6, paddingRight: 15 },
  needDot: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  recenterWrap: { position: 'absolute', right: 14, zIndex: 30, alignItems: 'flex-end' },
  recenterBtn: { width: 46, height: 46, borderRadius: 23, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  sheetHead: { paddingTop: 2, paddingBottom: 2, alignSelf: 'stretch' },
  summary: { position: 'absolute', left: 16, right: 16, top: 30 },
  top: { position: 'absolute', top: 8, left: 10, right: 10, padding: 6, zIndex: 40, borderRadius: 22, borderWidth: StyleSheet.hairlineWidth },
  navMask: { position: 'absolute', left: 0, right: 0, bottom: 0, height: NAV_CLEARANCE + 2, zIndex: 21, elevation: 15 },
  placeChip: { flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'flex-start', marginTop: 6, marginLeft: 2, borderWidth: 1, borderRadius: 999, paddingHorizontal: 11, paddingVertical: 5 },
  topRow: { flexDirection: 'row', alignItems: 'center', minHeight: 40 },
  iconBtn: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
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
  searchInput: { flex: 1, fontSize: 15, paddingVertical: 8, paddingHorizontal: 4 },
  sheet: {
    position: 'absolute', left: 0, right: 0, bottom: 0, zIndex: 20,
    borderTopLeftRadius: 28, borderTopRightRadius: 28, borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 16, paddingTop: 8,
  },
  grab: { width: 44, height: 5, borderRadius: 3, alignSelf: 'center', marginTop: 4, marginBottom: 14 },
  hero: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, borderRadius: 18, paddingHorizontal: 12, paddingVertical: 11 },
  heroIcon: { width: 40, height: 40, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  heroTag: { fontSize: 10.5, fontWeight: '800', letterSpacing: 0.8 },
  heroPrice: { fontSize: 26, fontWeight: '800', letterSpacing: -0.6 },
  heroName: { fontSize: 15, fontWeight: '800', marginTop: 1 },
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
