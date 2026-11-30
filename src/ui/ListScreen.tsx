import React, { useMemo, useState } from 'react';
import { View, Text, ScrollView, StyleSheet, Pressable, TextInput } from 'react-native';
import { useStore, stationsFor, currentFuel, activeDiscounts , datasetTimeFor} from '../state/store';
import { withDistance } from '../data/analysis';
import { applyDiscountsAll, type PricedStation } from '../data/discounts';
import { haversineKm } from '../data/geo';
import { Chip, titleCase, fmtAddress } from './components';
import { StationDetail } from './StationDetail';
import { NAV_CLEARANCE } from './BottomNav';
import { openState } from '../data/hours';
import { FadeInView, PressScale } from './motion';
import { SkeletonRows } from './components';
import type { Theme } from './theme';

type Sort = 'efectiu' | 'preu' | 'dist';

function fmt(n: number, dec = 3): string {
  return n.toFixed(dec).replace('.', ',');
}

export function ListScreen({ theme, onShowMap }: { theme: Theme; onShowMap?: () => void }) {
  const { location, settings, datasets, favorites, discounts, sourceChecks, loading, error } = useStore();
  const fuel = currentFuel(settings);
  const fetchedMin = useMemo(() => {
    const ts = Object.values(datasets).filter((d) => d && d.fetchedAt).map((d) => d.fetchedAt);
    return ts.length ? Math.max(0, Math.round((Date.now() - Math.min(...ts)) / 60000)) : null;
  }, [datasets]);
  const dsTime = useMemo(() => datasetTimeFor(datasets, fuel.id), [datasets, fuel.id]);
  const offlineNote = `Sense connexió. Preus baixats fa ${fetchedMin ?? '?'} min${dsTime ? ` · dades del Ministeri: ${dsTime.slice(0, -3)}` : ''}.`;
  const [sort, setSort] = useState<Sort>('efectiu');
  const [only24h, setOnly24h] = useState(false);
  const [onlyFav, setOnlyFav] = useState(false);
  const [brandFilter, setBrandFilter] = useState('');
  const [selected, setSelected] = useState<PricedStation | null>(null);

  const list = useMemo(() => {
    if (!location) return [];
    const active = activeDiscounts(discounts, sourceChecks);
    let all = applyDiscountsAll(withDistance(stationsFor(datasets, fuel.id), location), active) as (PricedStation & { distKm: number })[];
    all = all.filter((s) => s.distKm <= settings.radiusKm);
    if (only24h) all = all.filter((s) => /24\s*h/i.test(s.horario));
    if (onlyFav) all = all.filter((s) => favorites.includes(s.id));
    if (brandFilter.trim()) {
      const q = brandFilter.trim().toUpperCase();
      all = all.filter((s) => s.rotulo.toUpperCase().includes(q));
    }
    const key = (s: PricedStation & { distKm: number }) =>
      sort === 'efectiu' ? s.effectivePrice : sort === 'preu' ? s.price : s.distKm;
    const sorted = all.sort((a, b) => key(a) - key(b));
    // el filtre de cerca opera sobre TOT el dataset; el tall de 300 només s'aplica sense cerca
    return brandFilter.trim() ? sorted : sorted.slice(0, 300);
  }, [location, datasets, fuel.id, settings.radiusKm, discounts, sourceChecks, sort, only24h, onlyFav, brandFilter, favorites]);

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingTop: 54, paddingBottom: NAV_CLEARANCE + 70 }}>
        <Text style={[styles.h1, { color: theme.text }]}>Llista</Text>
        <Text style={{ color: theme.textSoft, fontSize: 11, marginTop: 2 }}>
          {list.length === 300 && !brandFilter.trim() ? '300+' : list.length} estacions dins de {settings.radiusKm} km · distàncies en línia recta · {fuel.name}
        </Text>
        {!!error && list.length > 0 && (
          <View style={{ marginTop: 8, backgroundColor: theme.dark ? '#3d2c10' : '#fdf0d5', borderColor: theme.warn, borderWidth: 1, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6 }}>
            <Text style={{ color: theme.warn, fontSize: 11, fontWeight: '700' }}>{offlineNote}</Text>
          </View>
        )}

        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 12 }}>
          <Chip theme={theme} label="Preu efectiu" on={sort === 'efectiu'} onPress={() => setSort('efectiu')} />
          <Chip theme={theme} label="Preu oficial" on={sort === 'preu'} onPress={() => setSort('preu')} />
          <Chip theme={theme} label="Distància" on={sort === 'dist'} onPress={() => setSort('dist')} />
          <Chip theme={theme} label="24 h" on={only24h} onPress={() => setOnly24h(!only24h)} />
          <Chip theme={theme} label="★ Favorites" on={onlyFav} onPress={() => setOnlyFav(!onlyFav)} />
        </ScrollView>
        <TextInput
          style={[styles.input, { color: theme.text, borderColor: theme.cardBorder, backgroundColor: theme.card }]}
          placeholder="Filtra per marca (p. ex. Repsol)"
          placeholderTextColor={theme.textSoft}
          value={brandFilter}
          onChangeText={setBrandFilter}
        />

        {list.map((s, i) => (
          <FadeInView key={s.id} delay={Math.min(i, 10) * 45} dy={14}>
          <Pressable
            onPress={() => setSelected(s)}
            style={[styles.row, { backgroundColor: theme.card, borderColor: i === 0 ? theme.accent : theme.cardBorder, borderWidth: i === 0 ? 1.8 : 1 }]}
          >
            <Text style={{ color: theme.textSoft, fontSize: 11, width: 20, fontWeight: '700' }}>{i + 1}</Text>
            <View style={{ flex: 1 }}>
              <Text style={{ color: theme.text, fontWeight: '700', fontSize: 13 }} numberOfLines={1}>
                {favorites.includes(s.id) ? '★ ' : ''}
                {titleCase(s.rotulo)} · {titleCase(s.municipio)}
              </Text>
              <Text style={{ color: theme.textSoft, fontSize: 10.5, marginTop: 1 }} numberOfLines={1}>
                {s.distKm.toFixed(1).replace('.', ',')} km · {fmtAddress(s.address)} · {(() => { const o = openState(s.horario); return o.is24h ? '24 h' : o.state === 'open' ? o.label : o.state === 'closed' ? 'Tancat ara' : 'horari limitat'; })()}
                {s.saldoCts > 0 ? ` · +${s.saldoCts} c/l saldo` : ''}
              </Text>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <Text style={{ color: theme.accent, fontWeight: '800', fontSize: 15 }}>{fmt(s.effectivePrice)}</Text>
              {s.instantCts > 0 && (
                <Text style={{ color: theme.textSoft, fontSize: 10, textDecorationLine: 'line-through' }}>{fmt(s.basePrice)}</Text>
              )}
            </View>
          </Pressable>
          </FadeInView>
        ))}
        {list.length === 0 && loading && <SkeletonRows theme={theme} n={6} />}
        {list.length === 0 && !loading && (
          <View style={{ marginTop: 20 }}>
            <Text style={{ color: theme.textSoft }}>
              {error ?? (location ? 'Cap estació coincideix amb els filtres.' : 'Esperant la ubicació…')}
            </Text>
            {error && (
              <PressScale onPress={() => useStore.getState().refresh()} style={{ marginTop: 10, alignSelf: 'flex-start', backgroundColor: theme.accent, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 8 }}>
                <Text style={{ color: theme.accentOn, fontWeight: '800', fontSize: 12 }}>Reintenta</Text>
              </PressScale>
            )}
          </View>
        )}
      </ScrollView>

      {selected && (
        <View style={[styles.detail, { backgroundColor: theme.dark ? '#0d1f31' : theme.card, borderColor: theme.cardBorder }]}>
          <StationDetail
            theme={theme}
            onShowMap={onShowMap}
            s={selected}
            distKm={location ? haversineKm(location, selected) : null}
            onClose={() => setSelected(null)}
          />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  h1: { fontSize: 22, fontWeight: '800' },
  input: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8, fontSize: 13, marginTop: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 13, padding: 11, marginTop: 8 },
  detail: {
    position: 'absolute', left: 0, right: 0, bottom: 0, maxHeight: '78%',
    borderTopLeftRadius: 22, borderTopRightRadius: 22, borderTopWidth: 1, padding: 16, paddingBottom: NAV_CLEARANCE + 10,
  },
});
