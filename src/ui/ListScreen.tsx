import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, StyleSheet, Pressable, TextInput, FlatList, RefreshControl, ScrollView, Animated, Easing, PanResponder } from 'react-native';
import { useStore, stationsFor, currentFuel, activeDiscounts, datasetTimeFor, fetchedAtFor, realFillCost } from '../state/store';
import { withDistance } from '../data/analysis';
import { applyDiscounts, applyDiscountsAll, type PricedStation } from '../data/discounts';
import { haversineKm } from '../data/geo';
import { Chip, titleCase, fmtAddress, SkeletonRows, elevation } from './components';
import { StationDetail } from './StationDetail';
import { NAV_CLEARANCE } from './BottomNav';
import { openState } from '../data/hours';
import { FadeInView, PressScale } from './motion';
import { formatAge } from './formatAge';
import { useBackLayer } from './useBackLayer';
import type { Theme } from './theme';
import { Icon } from './icons';

type Sort = 'cost' | 'efectiu' | 'preu' | 'dist';
type Row = PricedStation & { distKm: number };

const LIMIT = 300;

function fmt(n: number, dec = 3): string {
  return n.toFixed(dec).replace('.', ',');
}

/** Normalitza per cercar sense accents ni majúscules («Plaça» = «plaza» ≈ «placa»). */
const norm = (s: string) => (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

function openLabel(horario: string): string {
  const o = openState(horario);
  if (o.is24h) return '24 h';
  if (o.state === 'open') return o.label.replace('Obert fins a les ', 'Obert fins ');
  if (o.state === 'closed') return 'Tancat ara';
  return '';
}

const StationRow = React.memo(function StationRow({
  theme,
  s,
  index,
  fav,
  onPress,
  cost,
}: {
  theme: Theme;
  s: Row;
  index: number;
  fav: boolean;
  onPress: (s: Row) => void;
  cost?: number | null; // cost real d'omplir (ordre «Cost real»)
}) {
  const first = index === 0;
  const open = openLabel(s.horario);
  const closed = open === 'Tancat ara';
  const parts = [`${s.distKm.toFixed(1).replace('.', ',')} km`, open, s.address ? fmtAddress(s.address) : ''].filter(Boolean);
  return (
    // Només les primeres files entren animades: les que apareixen fent scroll surten ja al seu lloc
    // (abans cada fila nova es retardava i feia "salts" mentre lliscaves).
    <FadeInView delay={index < 12 ? index * 30 : 0} dy={index < 12 ? 12 : 0} duration={index < 12 ? 260 : 0}>
      <Pressable
        onPress={() => onPress(s)}
        accessibilityRole="button"
        style={({ pressed }) => [
          styles.row,
          {
            backgroundColor: theme.card,
            borderColor: first ? theme.accentLine : theme.cardBorder,
            borderWidth: 1,
            opacity: pressed ? 0.7 : closed ? 0.72 : 1,
            transform: [{ scale: pressed ? 0.985 : 1 }],
          },
        ]}
      >
        <Text style={{ color: first ? theme.accent : theme.textSoft, fontSize: 12, width: 24, fontWeight: '800' }}>{index + 1}</Text>
        <View style={{ flex: 1 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
            {fav && <Icon name="starFill" size={14} color={theme.gold} />}
            <Text style={{ color: theme.text, fontWeight: '700', fontSize: 14, flexShrink: 1 }} numberOfLines={1}>
              {titleCase(s.rotulo)} · {titleCase(s.municipio)}
            </Text>
          </View>
          <Text style={{ color: closed ? theme.warn : theme.textSoft, fontSize: 11.5, marginTop: 2 }} numberOfLines={1}>
            {parts.join(' · ')}
            {s.saldoCts > 0 ? ` · +${s.saldoCts} c/l saldo` : ''}
          </Text>
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <Text style={{ color: theme.accent, fontWeight: '800', fontSize: 16 }}>{fmt(s.effectivePrice)} €</Text>
          {cost != null ? (
            <Text style={{ color: theme.textSoft, fontSize: 11, fontWeight: '700' }}>≈{fmt(cost, 2)} € ple</Text>
          ) : s.instantCts > 0 ? (
            <Text style={{ color: theme.textSoft, fontSize: 10.5, textDecorationLine: 'line-through' }}>{fmt(s.basePrice)}</Text>
          ) : null}
        </View>
      </Pressable>
    </FadeInView>
  );
});

export function ListScreen({ theme, onShowMap }: { theme: Theme; onShowMap?: () => void }) {
  const { location, settings, datasets, favorites, discounts, sourceChecks, loading, error } = useStore();
  const fuel = currentFuel(settings);
  const fetchedAt = useMemo(() => fetchedAtFor(datasets, fuel.id), [datasets, fuel.id]);
  const dsTime = useMemo(() => datasetTimeFor(datasets, fuel.id), [datasets, fuel.id]);
  const age = fetchedAt ? formatAge(fetchedAt) : null;
  const [sort, setSort] = useState<Sort>('efectiu');
  const [only24h, setOnly24h] = useState(false);
  const [onlyOpen, setOnlyOpen] = useState(false);
  const [onlyFav, setOnlyFav] = useState(false);
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<PricedStation | null>(null);
  const [pulling, setPulling] = useState(false);
  const listRef = useRef<FlatList<Row>>(null);
  const active = useMemo(() => activeDiscounts(discounts, sourceChecks), [discounts, sourceChecks]);
  const favSet = useMemo(() => new Set(favorites), [favorites]);

  const { list, total } = useMemo(() => {
    if (!location) return { list: [] as Row[], total: 0 };
    let all = applyDiscountsAll(withDistance(stationsFor(datasets, fuel.id, !!settings.showRestricted), location), active) as Row[];
    all = all.filter((s) => s.distKm <= settings.radiusKm);
    if (only24h) all = all.filter((s) => openState(s.horario).is24h || /24\s*h/i.test(s.horario));
    if (onlyOpen) all = all.filter((s) => openState(s.horario).state !== 'closed');
    if (onlyFav) all = all.filter((s) => favSet.has(s.id));
    const q = norm(query.trim());
    if (q) all = all.filter((s) => norm(`${s.rotulo} ${s.municipio} ${s.address}`).includes(q));
    const key = (s: Row) =>
      sort === 'cost'
        ? realFillCost(s.effectivePrice, s.distKm, settings.fillLitres, settings.consumptionL100).total
        : sort === 'efectiu'
          ? s.effectivePrice
          : sort === 'preu'
            ? s.price
            : s.distKm;
    const sorted = all.sort((a, b) => key(a) - key(b) || a.distKm - b.distKm);
    // amb cerca es mostra tot; sense cerca, les 300 primeres (la resta, filtrant)
    return { list: q ? sorted : sorted.slice(0, LIMIT), total: sorted.length };
  }, [location, datasets, fuel.id, settings.radiusKm, settings.showRestricted, settings.fillLitres, settings.consumptionL100, active, sort, only24h, onlyOpen, onlyFav, query, favSet]);

  // En canviar l'ordre o els filtres, torna a dalt (si no, quedes a mitja llista d'un altre ordre).
  useEffect(() => {
    listRef.current?.scrollToOffset({ offset: 0, animated: true });
  }, [sort, only24h, onlyOpen, onlyFav, fuel.id]);

  // La fitxa segueix les dades (canvi de combustible, refresc): mai un preu d'un altre producte.
  useEffect(() => {
    if (!selected) return;
    const fresh = stationsFor(datasets, fuel.id).find((x) => x.id === selected.id);
    if (fresh) setSelected(applyDiscounts(fresh, active));
    else setSelected(null);
  }, [datasets, fuel.id, active]); // eslint-disable-line react-hooks/exhaustive-deps

  useBackLayer(!!selected, () => setSelected(null));

  const onPress = useCallback((s: Row) => setSelected(s), []);
  const onRefresh = useCallback(async () => {
    setPulling(true);
    try {
      await useStore.getState().refresh(true);
    } finally {
      setPulling(false);
    }
  }, []);

  const filtersOn = only24h || onlyOpen || onlyFav || !!query.trim();
  const countLabel = total > list.length ? `${list.length} de ${total}` : `${list.length}`;

  const header = (
    <View>
      <Text style={[styles.h1, { color: theme.text }]}>Llista</Text>
      <Text style={{ color: theme.textSoft, fontSize: 12, marginTop: 2 }}>
        {countLabel} {list.length === 1 ? 'estació' : 'estacions'} dins de {settings.radiusKm} km · {fuel.name}
        {age ? ` · baixats ${age}` : ''}
      </Text>
      {!!error && list.length > 0 && (
        <View style={[styles.banner, { backgroundColor: theme.warnSoft, borderColor: theme.warn }]}>
          <Text style={{ color: theme.warn, fontSize: 12, fontWeight: '700' }}>
            {`No s'han pogut actualitzar els preus. Mostrant els baixats ${age ?? 'fa una estona'}${dsTime ? ` · dades del Ministeri: ${dsTime.slice(0, -3)}` : ''}.`}
          </Text>
        </View>
      )}

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 12 }} keyboardShouldPersistTaps="handled">
        <Chip theme={theme} label="Preu efectiu" on={sort === 'efectiu'} onPress={() => setSort('efectiu')} />
        <Chip theme={theme} label="Cost real" on={sort === 'cost'} onPress={() => setSort('cost')} />
        <Chip theme={theme} label="Preu oficial" on={sort === 'preu'} onPress={() => setSort('preu')} />
        <Chip theme={theme} label="Distància" on={sort === 'dist'} onPress={() => setSort('dist')} />
        <Chip theme={theme} label="Oberta ara" on={onlyOpen} onPress={() => setOnlyOpen(!onlyOpen)} />
        <Chip theme={theme} label="24 h" on={only24h} onPress={() => setOnly24h(!only24h)} />
        <Chip theme={theme} label={`Favorites${favorites.length ? ` (${favorites.length})` : ''}`} on={onlyFav} onPress={() => setOnlyFav(!onlyFav)} />
      </ScrollView>
      <View style={[styles.search, { borderColor: theme.cardBorder, backgroundColor: theme.card }]}>
        <TextInput
          style={{ flex: 1, color: theme.text, fontSize: 14, paddingVertical: 9 }}
          placeholder="Filtra per marca, municipi o adreça"
          placeholderTextColor={theme.textSoft}
          value={query}
          onChangeText={setQuery}
          returnKeyType="search"
          autoCorrect={false}
        />
        {query.length > 0 && (
          <Pressable onPress={() => setQuery('')} hitSlop={10} accessibilityLabel="Esborra el filtre">
            <Icon name="close" size={17} color={theme.textSoft} />
          </Pressable>
        )}
      </View>
    </View>
  );

  const empty = loading ? (
    <SkeletonRows theme={theme} n={6} />
  ) : (
    <FadeInView style={{ marginTop: 24, alignItems: 'flex-start' }}>
      <Text style={{ color: theme.textSoft, fontSize: 13.5, lineHeight: 20 }}>
        {error ??
          (!location
            ? 'Esperant la ubicació…'
            : filtersOn
              ? onlyFav && favorites.length === 0
                ? 'Encara no tens favorites. Obre una benzinera i prem ☆ per afegir-la.'
                : 'Cap estació coincideix amb els filtres.'
              : 'No hi ha estacions amb preu per a aquest combustible en aquest radi.')}
      </Text>
      {error ? (
        <PressScale onPress={() => useStore.getState().refresh(true)} style={[styles.cta, { backgroundColor: theme.accent }]}>
          <Text style={{ color: theme.accentOn, fontWeight: '800', fontSize: 13 }}>Reintenta</Text>
        </PressScale>
      ) : filtersOn ? (
        <PressScale
          onPress={() => {
            setOnly24h(false);
            setOnlyOpen(false);
            setOnlyFav(false);
            setQuery('');
          }}
          style={[styles.cta, { borderWidth: 1, borderColor: theme.accent }]}
        >
          <Text style={{ color: theme.accent, fontWeight: '800', fontSize: 13 }}>Treu els filtres</Text>
        </PressScale>
      ) : null}
    </FadeInView>
  );

  return (
    <View style={{ flex: 1 }}>
      <FlatList
        ref={listRef}
        data={list}
        keyExtractor={(s) => s.id}
        renderItem={({ item, index }) => (
          <StationRow
            theme={theme}
            s={item}
            index={index}
            fav={favSet.has(item.id)}
            onPress={onPress}
            cost={sort === 'cost' ? realFillCost(item.effectivePrice, item.distKm, settings.fillLitres, settings.consumptionL100).total : null}
          />
        )}
        ListHeaderComponent={header}
        ListEmptyComponent={empty}
        contentContainerStyle={{ padding: 16, paddingTop: 30, paddingBottom: NAV_CLEARANCE + 40 }}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        initialNumToRender={14}
        windowSize={9}
        refreshControl={
          <RefreshControl refreshing={pulling} onRefresh={onRefresh} tintColor={theme.accent} colors={[theme.accent]} progressBackgroundColor={theme.card} />
        }
      />

      {selected && (
        <DetailSheet theme={theme} onClose={() => setSelected(null)}>
          <StationDetail
            theme={theme}
            onShowMap={onShowMap}
            s={selected}
            distKm={location ? haversineKm(location, selected) : null}
            onClose={() => setSelected(null)}
          />
        </DetailSheet>
      )}
    </View>
  );
}

/** Full inferior amb fons enfosquit: puja amb una molla, es tanca tocant fora o lliscant-lo avall. */
function DetailSheet({ theme, onClose, children }: { theme: Theme; onClose: () => void; children: React.ReactNode }) {
  const t = useRef(new Animated.Value(0)).current;
  const drag = useRef(new Animated.Value(0)).current;
  const closing = useRef(false);
  const close = useCallback(() => {
    if (closing.current) return;
    closing.current = true;
    Animated.parallel([
      Animated.timing(t, { toValue: 0, duration: 200, easing: Easing.in(Easing.cubic), useNativeDriver: true }),
      Animated.timing(drag, { toValue: 0, duration: 200, useNativeDriver: true }),
    ]).start(() => onClose());
  }, [t, drag, onClose]);
  useEffect(() => {
    Animated.spring(t, { toValue: 1, useNativeDriver: true, speed: 14, bounciness: 4 }).start();
  }, [t]);
  const pan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => g.dy > 8 && Math.abs(g.dy) > Math.abs(g.dx) * 1.2,
      onPanResponderMove: (_, g) => drag.setValue(Math.max(0, g.dy)),
      onPanResponderRelease: (_, g) => {
        if (g.dy > 90 || g.vy > 0.7) closeRef.current();
        else Animated.spring(drag, { toValue: 0, useNativeDriver: true, speed: 18, bounciness: 8 }).start();
      },
      onPanResponderTerminate: () => Animated.spring(drag, { toValue: 0, useNativeDriver: true }).start(),
    }),
  ).current;
  const closeRef = useRef(close);
  closeRef.current = close;
  return (
    <View style={StyleSheet.absoluteFill}>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: theme.overlay, opacity: t }]}>
        <Pressable style={{ flex: 1 }} onPress={close} accessibilityLabel="Tanca la fitxa" />
      </Animated.View>
      <Animated.View
        style={[
          styles.detail,
          elevation(theme, 3),
          {
            backgroundColor: theme.sheet,
            borderColor: theme.cardBorder,
            opacity: t.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, 1, 1] }),
            transform: [{ translateY: Animated.add(t.interpolate({ inputRange: [0, 1], outputRange: [420, 0] }), drag) }],
          },
        ]}
      >
        <View {...pan.panHandlers} style={{ paddingTop: 6, paddingBottom: 8, marginTop: -6 }}>
          <View style={[styles.grab, { backgroundColor: theme.textFaint, opacity: 0.45 }]} />
        </View>
        {children}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  h1: { fontSize: 28, fontWeight: '800', letterSpacing: -0.6 },
  banner: { marginTop: 8, borderWidth: 1, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderRadius: 14, paddingHorizontal: 14, marginTop: 12, marginBottom: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 18, paddingVertical: 13, paddingHorizontal: 14, marginTop: 8 },
  cta: { marginTop: 12, borderRadius: 12, paddingHorizontal: 16, paddingVertical: 9 },
  grab: { width: 44, height: 5, borderRadius: 3, alignSelf: 'center', marginBottom: 6 },
  detail: {
    position: 'absolute', left: 0, right: 0, bottom: 0, maxHeight: '80%',
    borderTopLeftRadius: 28, borderTopRightRadius: 28, borderTopWidth: 1, padding: 16, paddingTop: 10, paddingBottom: NAV_CLEARANCE + 10,
  },
});
