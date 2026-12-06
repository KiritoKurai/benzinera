import React, { useEffect, useRef, useState } from 'react';
import { View, Text, Pressable, StyleSheet, Linking, Platform, ScrollView, Animated } from 'react-native';
import type { Theme } from './theme';
import { Icon } from './icons';
import type { PricedStation } from '../data/discounts';
import { useStore, realFillCost } from '../state/store';
import { routeTrip } from '../data/routing';
import { getDevicePosition } from './useLocation';
import { statsFor, type StationStats } from '../data/history';
import { titleCase, fmtAddress, elevation, AnimatedNumber } from './components';
import { FadeInView, Pop, PressScale } from './motion';
import { localAverage } from '../data/analysis';
import { fetchOfficialHistory, type OfficialPoint } from '../data/ministerio';
import { COMMON_FUELS } from '../data/fuelCatalog';
import { PriceChart } from './PriceChart';
import { openState } from '../data/hours';
import { bestDayToFill } from '../data/bestDay';

function fmt(n: number, dec = 3): string {
  return n.toFixed(dec).replace('.', ',');
}

function fmtDate(ts: number): string {
  const d = new Date(ts);
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
}

/** Fitxa completa d'una estació: preu, descomptes, estadístiques locals, favorits, navegació. */
export function StationDetail({ theme, s, distKm, onClose, onShowMap, scrollEnabled = true, bottomPad = 0 }: { theme: Theme; s: PricedStation; distKm: number | null; onClose: () => void; onShowMap?: () => void; scrollEnabled?: boolean; bottomPad?: number }) {
  const { favorites, settings, datasets, location } = useStore();
  const fav = favorites.includes(s.id);
  const open = openState(s.horario || '');
  const fillLitres = settings.fillLitres;
  // Mitjana del MATEIX combustible (abans podia agafar el dataset d'un altre producte).
  const ds = Object.entries(datasets).find(([k, x]) => k.endsWith(`:${settings.fuelId}`) && x.stations.some((st) => st.id === s.id))?.[1];
  const avg = ds && location ? localAverage(ds.stations, location, 8) : null;
  const fillSaving = avg !== null ? (avg - s.effectivePrice) * fillLitres : null;
  const [stats, setStats] = useState<StationStats | null>(null);
  const [hist, setHist] = useState<OfficialPoint[] | null | 'loading' | 'legacy'>('loading');
  const [tripBusy, setTripBusy] = useState(false);
  const [tripErr, setTripErr] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    statsFor(s.id, settings.fuelId).then((st) => alive && setStats(st));
    return () => {
      alive = false;
    };
  }, [s.id, settings.fuelId]);

  // L'històric oficial (14 peticions al Ministeri) només es baixa quan obres «Evolució del preu».
  const [showHist, setShowHist] = useState(false);
  const chev = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.spring(chev, { toValue: showHist ? 1 : 0, useNativeDriver: true, speed: 18, bounciness: 6 }).start();
  }, [showHist, chev]);
  useEffect(() => {
    if (!showHist) return;
    let alive = true;
    const fuel = COMMON_FUELS.find((f) => f.id === settings.fuelId) ?? COMMON_FUELS[0];
    setHist('loading');
    fetchOfficialHistory(s, fuel).then((h) => alive && setHist(h));
    return () => {
      alive = false;
    };
  }, [showHist, s.id, settings.fuelId]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <ScrollView style={{ flexGrow: 0, flexShrink: 1 }} contentContainerStyle={{ paddingBottom: bottomPad }} showsVerticalScrollIndicator={false} scrollEnabled={scrollEnabled} bounces={false} overScrollMode="never">
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Text style={[styles.title, { color: theme.text }]} numberOfLines={1}>
          {titleCase(s.rotulo)}
        </Text>
        <View style={{ flexDirection: 'row', gap: 14, alignItems: 'center' }}>
          <PressScale onPress={() => useStore.getState().toggleFavorite(s.id)} hitSlop={10} scaleTo={0.8}>
            <Pop trigger={fav}>
              <Icon name={fav ? 'starFill' : 'star'} size={23} color={fav ? theme.gold : theme.textSoft} />
            </Pop>
          </PressScale>
          <Pressable onPress={onClose} hitSlop={10} accessibilityLabel="Tanca la fitxa" style={({ pressed }) => [styles.closeBtn, { backgroundColor: theme.surfaceAlt, opacity: pressed ? 0.6 : 1 }]}>
            <Icon name="close" size={16} color={theme.textSoft} />
          </Pressable>
        </View>
      </View>
      <Text style={{ color: theme.textSoft, fontSize: 12.5, marginTop: 3 }} numberOfLines={1}>
        {[s.address ? fmtAddress(s.address) : '', titleCase(s.municipio), distKm !== null ? `${distKm.toFixed(1).replace('.', ',')} km` : ''].filter(Boolean).join(' · ')}
      </Text>

      <FadeInView delay={40} dy={10} duration={260}>
      <View style={[styles.priceRow, { backgroundColor: theme.accentSoft, borderColor: theme.accentLine }]}>
        <View>
          <Text style={{ color: theme.textSoft, fontSize: 10, fontWeight: '700', letterSpacing: 0.6 }}>PREU OFICIAL</Text>
          <Text style={[styles.bigPrice, { color: s.instantCts > 0 ? theme.textSoft : theme.accent, textDecorationLine: s.instantCts > 0 ? 'line-through' : 'none' }]}>
            {fmt(s.basePrice)} €
          </Text>
        </View>
        {open.state !== 'unknown' && (
          <View style={{ marginLeft: 'auto', backgroundColor: open.state === 'open' ? theme.accent : 'transparent', borderWidth: open.state === 'open' ? 0 : 1, borderColor: theme.warn, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3, alignSelf: 'flex-start' }}>
            <Text style={{ color: open.state === 'open' ? theme.accentOn : theme.warn, fontSize: 10, fontWeight: '800' }}>{open.is24h ? '24H' : open.state === 'open' ? 'OBERT' : 'TANCAT'}</Text>
          </View>
        )}
        {s.instantCts > 0 && (
          <View>
            <Text style={{ color: theme.textSoft, fontSize: 10, fontWeight: '700', letterSpacing: 0.6 }}>PAGUES ARA</Text>
            <AnimatedNumber value={s.effectivePrice} format={(n) => `${fmt(n)} €`} style={[styles.bigPrice, { color: theme.accent }]} />
          </View>
        )}
        {s.saldoCts > 0 && (
          <View>
            <Text style={{ color: theme.textSoft, fontSize: 10, fontWeight: '700', letterSpacing: 0.6 }}>ACUMULES</Text>
            <Text style={[styles.bigPrice, { color: theme.gold }]}>+{s.saldoCts} c/l</Text>
          </View>
        )}
      </View>

      </FadeInView>

      <FadeInView delay={90} dy={10} duration={260}>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Pressable
          style={({ pressed }) => [styles.dirBtn, { flex: 1, borderColor: theme.accentLine, backgroundColor: theme.accentSoft, opacity: tripBusy ? 0.5 : pressed ? 0.7 : 1, transform: [{ scale: pressed ? 0.97 : 1 }] }]}
          disabled={tripBusy}
          onPress={async () => {
            let from = useStore.getState().location;
            if (!from) { setTripErr('Sense la teva posició no puc calcular el trajecte.'); return; }
            setTripBusy(true); setTripErr(null);
            // Origen aproximat (posició recordada): mai en silenci. Demanem un fix nou primer.
            if (useStore.getState().locationApproximate) {
              const fresh = await getDevicePosition();
              if (fresh) {
                useStore.getState().setLocation(fresh, undefined, false);
                from = fresh;
              } else {
                setTripBusy(false);
                setTripErr('La posició guardada és aproximada. Prem ◎ al mapa per actualitzar el GPS i torna-ho a provar.');
                return;
              }
            }
            try {
              const t = await routeTrip(from, s);
              useStore.getState().setTrip({ ...t, from, to: { lat: s.lat, lon: s.lon }, toLabel: titleCase(s.rotulo), toId: s.id });
              const lats = t.geometry.map((p) => p.lat);
              const lons = t.geometry.map((p) => p.lon);
              const pad = 0.015;
              useStore.getState().requestMapFit(
                { lat: Math.max(...lats) + pad, lon: Math.max(...lons) + pad },
                { lat: Math.min(...lats) - pad, lon: Math.min(...lons) - pad },
              );
              onShowMap?.(); // salta a la pestanya Mapa si venim de la Llista
              onClose(); // mostra el mapa amb el trajecte
            } catch {
              setTripErr('No s\'ha pogut calcular el trajecte. Torna-ho a provar.');
            } finally {
              setTripBusy(false);
            }
          }}
        >
          <Text style={{ color: theme.accent, fontWeight: '800', fontSize: 13.5 }}>
            {tripBusy ? 'Calculant…' : 'Veure el trajecte'}
          </Text>
        </Pressable>
        <Pressable
          style={({ pressed }) => [styles.dirBtn, elevation(theme, 1), { flex: 1, borderColor: theme.accent, backgroundColor: theme.accent, opacity: pressed ? 0.85 : 1, transform: [{ scale: pressed ? 0.97 : 1 }] }]}
          onPress={() => {
            const web = `https://www.google.com/maps/dir/?api=1&destination=${s.lat},${s.lon}&travelmode=driving`;
            // Sense l'app de Google Maps, el «google.navigation:» falla: obrim la web en lloc de no fer res.
            if (Platform.OS === 'android') {
              Linking.openURL(`google.navigation:q=${s.lat},${s.lon}`).catch(() => Linking.openURL(web).catch(() => {}));
            } else {
              Linking.openURL(web).catch(() => {});
            }
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><Icon name="nav" size={16} color={theme.accentOn} accent={theme.accentOn} /><Text style={{ color: theme.accentOn, fontWeight: '800', fontSize: 13.5 }}>Guia'm</Text></View>
        </Pressable>
      </View>
      </FadeInView>
      {tripErr && <Text style={{ color: theme.warn, fontSize: 12, marginTop: 6 }}>{tripErr}</Text>}
      {distKm !== null && (
        <FadeInView delay={120}>
          <Text style={{ color: theme.textSoft, fontSize: 12.5, marginTop: 10, lineHeight: 18 }}>
            {(() => {
              const c = realFillCost(s.effectivePrice, distKm, fillLitres, settings.consumptionL100);
              return `Omplir ${fillLitres} L aquí: ${c.total.toFixed(2).replace('.', ',')} € (inclou ~${c.trip.toFixed(2).replace('.', ',')} € d'anada i tornada)`;
            })()}
          </Text>
        </FadeInView>
      )}
      {fillSaving !== null && fillSaving > 0.05 && (
        <FadeInView delay={140}>
          <View style={{ marginTop: 8, borderRadius: 12, paddingHorizontal: 11, paddingVertical: 8, backgroundColor: theme.goldSoft, borderWidth: 0 }}>
            <Text style={{ color: theme.text, fontSize: 12, fontWeight: '700' }}>
              Estalvi estimat: ~{fillSaving.toFixed(2).replace('.', ',')} € per ompliment de {fillLitres} L vs. mitjana dels 8 km (només preu, sense desplaçament)
            </Text>
          </View>
        </FadeInView>
      )}

      <Text style={{ color: theme.textSoft, fontSize: 12.5, marginTop: 10 }}>{open.label ? `${open.label} · ` : ''}{s.horario || 'Horari no disponible'}</Text>

      {s.applied.length > 0 && (
        <View style={{ marginTop: 6 }}>
          {s.applied.map((d) => (
            <Text key={d.id} style={{ color: theme.textSoft, fontSize: 11, marginTop: 2 }}>
              · {d.program}: {(d.valueType ?? 'cts') === 'pct' ? `${d.ctsPerL} %` : `${d.ctsPerL} c/l`} {d.kind === 'saldo' ? 'en saldo (per a futures compres)' : 'de descompte immediat'}
            </Text>
          ))}
          {s.skipped.length > 0 && (
            <Text style={{ color: theme.textSoft, fontSize: 10, marginTop: 3, fontStyle: 'italic' }}>
              {s.skipped.map((d) => d.program).join(', ')}: no acumulable, caducat o a reconfirmar; s'aplica només el millor benefici vigent.
            </Text>
          )}
        </View>
      )}

      <FadeInView delay={200} dy={10} duration={280}>
      <View style={[styles.statsBox, { backgroundColor: theme.surfaceAlt }]}>
        <Pressable
          onPress={() => setShowHist((v) => !v)}
          accessibilityRole="button"
          accessibilityState={{ expanded: showHist }}
          hitSlop={8}
          style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', opacity: pressed ? 0.6 : 1 })}
        >
          <Text style={{ color: theme.text, fontSize: 13.5, fontWeight: '800', flex: 1 }}>Evolució del preu</Text>
          <Text style={{ color: theme.accent, fontSize: 12.5, fontWeight: '800' }}>{showHist ? 'Amaga' : 'Mostra'}</Text>
          <Animated.View style={{ marginLeft: 4, transform: [{ rotate: chev.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '180deg'] }) }] }}><Icon name="chevronDown" size={17} color={theme.accent} /></Animated.View>
        </Pressable>
        {showHist && (
        <FadeInView dy={-6} duration={220}>
        {hist === 'loading' ? (
          <Text style={{ color: theme.textSoft, fontSize: 11, marginTop: 4 }}>Carregant l'històric oficial…</Text>
        ) : hist === 'legacy' ? (
          <Text style={{ color: theme.textSoft, fontSize: 11, marginTop: 4 }}>
            Històric no disponible amb aquestes dades desades. Es mostrarà quan els preus es tornin a baixar.
          </Text>
        ) : hist === null ? (
          <Text style={{ color: theme.textSoft, fontSize: 11, marginTop: 4 }}>No s'ha pogut carregar l'històric oficial (comprova la connexió i torna-ho a provar).</Text>
        ) : hist.length >= 2 ? (
          <View style={{ marginTop: 6 }}>
            <PriceChart theme={theme} points={hist} fuelShort={COMMON_FUELS.find((f) => f.id === settings.fuelId)?.short ?? ''} />
            {(() => {
              const bd = bestDayToFill(hist);
              return bd ? (
                <Text style={{ color: theme.textSoft, fontSize: 11, marginTop: 6 }}>
                  Els últims {bd.days} dies, el {bd.day} ha estat de mitjana {Math.abs(bd.diffCts).toFixed(1).replace('.', ',')} c/l més barat. Indicatiu: són només {bd.days} dies de dades.
                </Text>
              ) : (
                <Text style={{ color: theme.textSoft, fontSize: 11, marginTop: 6 }}>Millor dia per tombar: encara no hi ha prou dades per dir-ho amb fiabilitat.</Text>
              );
            })()}
          </View>
        ) : hist.length === 1 ? (
          <Text style={{ color: theme.textSoft, fontSize: 11, marginTop: 4 }}>
            Només hi ha un dia amb dades oficials ({hist[0].label}: {fmt(hist[0].price)} €). Amb més dies es dibuixarà l'evolució.
          </Text>
        ) : (
          <Text style={{ color: theme.textSoft, fontSize: 11, marginTop: 4 }}>
            El Ministeri no té preus d'aquesta benzinera per a aquest combustible els últims 14 dies.
          </Text>
        )}
        {stats && stats.points >= 2 && (
          <Text style={{ color: theme.textSoft, fontSize: 10, marginTop: 6 }}>
            A més, l'app ha observat aquesta benzinera {stats.points} cops des del {fmtDate(stats.since)}: mín {fmt(stats.min)} · mitjana {fmt(stats.avg)} · màx {fmt(stats.max)} € (observacions en directe, no diàries).
          </Text>
        )}
        </FadeInView>
        )}
      </View>
      </FadeInView>

    </ScrollView>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 20, fontWeight: '800', flex: 1, marginRight: 8, letterSpacing: -0.3 },
  priceRow: { flexDirection: 'row', gap: 22, marginTop: 12, borderWidth: 1, borderRadius: 18, padding: 14 },
  bigPrice: { fontSize: 24, fontWeight: '800', letterSpacing: -0.4 },
  statsBox: { marginTop: 12, borderRadius: 16, padding: 12 },
  closeBtn: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  dirBtn: { marginTop: 14, borderWidth: 1, borderRadius: 14, paddingVertical: 13, alignItems: 'center' },
});
