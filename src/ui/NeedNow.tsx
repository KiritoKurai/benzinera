import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, Pressable, StyleSheet, Animated, Easing, Linking, Platform, ActivityIndicator } from 'react-native';
import type { PricedStation } from '../data/discounts';
import type { LatLon } from '../data/types';
import { haversineKm } from '../data/geo';
import { openState } from '../data/hours';
import { realFillCost } from '../state/store';
import { getDeviceFix, type DeviceFix } from './useLocation';
import { titleCase, elevation } from './components';
import { FadeInView } from './motion';
import { Icon } from './icons';
import { useBackLayer } from './useBackLayer';
import { NAV_CLEARANCE } from './BottomNav';
import type { Theme } from './theme';

const MAX_KM = 15;

/** Rumb de a cap a b, en graus (0 = nord). */
function bearing(a: LatLon, b: LatLon): number {
  const toR = Math.PI / 180;
  const y = Math.sin((b.lon - a.lon) * toR) * Math.cos(b.lat * toR);
  const x = Math.cos(a.lat * toR) * Math.sin(b.lat * toR) - Math.sin(a.lat * toR) * Math.cos(b.lat * toR) * Math.cos((b.lon - a.lon) * toR);
  return ((Math.atan2(y, x) / toR) + 360) % 360;
}

export interface NeedNowPick {
  station: PricedStation;
  distKm: number;
  cost: number;
  trip: number;
  ahead: boolean;
  openLabel: string;
}

/**
 * Tria ràpida «Necessito benzina ja»: obertes ara, a menys de 15 km, ordenades pel cost real
 * (preu × litres + anada i tornada). Si et mous (GPS amb rumb), primer les que tens al davant.
 */
export function pickNeedNow(stations: PricedStation[], fix: DeviceFix, litres: number, consumption: number): NeedNowPick[] {
  const moving = fix.heading !== null && (fix.speed ?? 0) > 3; // > ~11 km/h
  const out: NeedNowPick[] = [];
  for (const s of stations) {
    const d = haversineKm(fix.loc, s);
    if (d > MAX_KM) continue;
    const o = openState(s.horario);
    if (o.state === 'closed') continue;
    let ahead = true;
    if (moving && d > 0.8) {
      const diff = Math.abs(((bearing(fix.loc, s) - (fix.heading as number) + 540) % 360) - 180);
      ahead = diff <= 70;
    }
    const c = realFillCost(s.effectivePrice, d, litres, consumption);
    out.push({ station: s, distKm: d, cost: c.total, trip: c.trip, ahead, openLabel: o.is24h ? '24 h' : o.state === 'open' ? o.label.replace('Obert fins a les ', 'fins ') : '' });
  }
  // les del davant primer; dins de cada grup, per cost real
  out.sort((a, b) => Number(b.ahead) - Number(a.ahead) || a.cost - b.cost);
  return out.slice(0, 4);
}

export function NeedNowSheet({
  theme,
  stations,
  fallbackLoc,
  litres,
  consumption,
  onOpen,
  onClose,
}: {
  theme: Theme;
  stations: PricedStation[];
  fallbackLoc: LatLon;
  litres: number;
  consumption: number;
  onOpen: (s: PricedStation) => void;
  onClose: () => void;
}) {
  const [fix, setFix] = useState<DeviceFix | null>(null);
  const [locating, setLocating] = useState(true);
  useEffect(() => {
    let alive = true;
    getDeviceFix().then((f) => {
      if (!alive) return;
      setFix(f ?? { loc: fallbackLoc, heading: null, speed: null });
      setLocating(false);
    });
    return () => {
      alive = false;
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const picks = useMemo(() => (fix ? pickNeedNow(stations, fix, litres, consumption) : []), [fix, stations, litres, consumption]);
  const moving = !!fix && fix.heading !== null && (fix.speed ?? 0) > 3;

  const t = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.spring(t, { toValue: 1, useNativeDriver: true, speed: 14, bounciness: 4 }).start();
  }, [t]);
  const close = () => {
    Animated.timing(t, { toValue: 0, duration: 180, easing: Easing.in(Easing.cubic), useNativeDriver: true }).start(() => onClose());
  };
  useBackLayer(true, close);

  const guide = (s: PricedStation) => {
    const web = `https://www.google.com/maps/dir/?api=1&destination=${s.lat},${s.lon}&travelmode=driving`;
    if (Platform.OS === 'android') Linking.openURL(`google.navigation:q=${s.lat},${s.lon}`).catch(() => Linking.openURL(web).catch(() => {}));
    else Linking.openURL(web).catch(() => {});
  };

  return (
    <View style={[StyleSheet.absoluteFill, { zIndex: 45, elevation: 45 }]}>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: theme.overlay, opacity: t }]}>
        <Pressable style={{ flex: 1 }} onPress={close} accessibilityLabel="Tanca" />
      </Animated.View>
      <Animated.View
        style={[
          styles.sheet,
          elevation(theme, 3),
          {
            backgroundColor: theme.sheet,
            borderColor: theme.cardBorder,
            opacity: t.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, 1, 1] }),
            transform: [{ translateY: t.interpolate({ inputRange: [0, 1], outputRange: [380, 0] }) }],
          },
        ]}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <View style={[styles.badge, { backgroundColor: theme.warn }]}>
            <Icon name="pump" size={20} color={theme.dark ? '#1a1205' : '#ffffff'} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ color: theme.text, fontSize: 18, fontWeight: '800' }}>Necessito benzina ja</Text>
            <Text style={{ color: theme.textSoft, fontSize: 12, marginTop: 1 }}>
              {locating ? 'Buscant on ets…' : moving ? 'Obertes ara, primer les del davant, pel cost real' : `Obertes ara a menys de ${MAX_KM} km, pel cost real`}
            </Text>
          </View>
          <Pressable onPress={close} hitSlop={10} accessibilityLabel="Tanca" style={[styles.close, { backgroundColor: theme.surfaceAlt }]}>
            <Icon name="close" size={16} color={theme.textSoft} />
          </Pressable>
        </View>

        {locating ? (
          <ActivityIndicator color={theme.accent} style={{ marginVertical: 28 }} />
        ) : picks.length === 0 ? (
          <Text style={{ color: theme.textSoft, fontSize: 13.5, marginTop: 18, marginBottom: 8 }}>
            No hi ha cap benzinera oberta amb preu a menys de {MAX_KM} km.
          </Text>
        ) : (
          picks.map((p, i) => (
            <FadeInView key={p.station.id} delay={i * 60} dy={10} duration={240}>
              <Pressable
                onPress={() => onOpen(p.station)}
                style={({ pressed }) => [
                  styles.row,
                  { backgroundColor: i === 0 ? theme.accentSoft : theme.surfaceAlt, borderColor: i === 0 ? theme.accentLine : 'transparent', opacity: pressed ? 0.75 : 1 },
                ]}
              >
                <View style={{ flex: 1 }}>
                  <Text style={{ color: theme.text, fontSize: 14.5, fontWeight: '800' }} numberOfLines={1}>
                    {titleCase(p.station.rotulo)}
                    <Text style={{ color: theme.textSoft, fontWeight: '600' }}>{` · ${p.distKm.toFixed(1).replace('.', ',')} km`}</Text>
                  </Text>
                  <Text style={{ color: theme.textSoft, fontSize: 11.5, marginTop: 2 }} numberOfLines={1}>
                    {[p.openLabel, moving ? (p.ahead ? 'al davant' : 'enrere') : '', `ple ≈ ${p.cost.toFixed(2).replace('.', ',')} €`].filter(Boolean).join(' · ')}
                  </Text>
                </View>
                <Text style={{ color: theme.accent, fontSize: 18, fontWeight: '800', marginRight: 10 }}>{p.station.effectivePrice.toFixed(3).replace('.', ',')}</Text>
                <Pressable
                  onPress={() => guide(p.station)}
                  hitSlop={6}
                  accessibilityLabel={`Guia'm a ${titleCase(p.station.rotulo)}`}
                  style={({ pressed }) => [styles.go, { backgroundColor: theme.accent, transform: [{ scale: pressed ? 0.9 : 1 }] }]}
                >
                  <Icon name="nav" size={17} color={theme.accentOn} accent={theme.accentOn} />
                </Pressable>
              </Pressable>
            </FadeInView>
          ))
        )}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  sheet: {
    position: 'absolute', left: 0, right: 0, bottom: 0,
    borderTopLeftRadius: 28, borderTopRightRadius: 28, borderTopWidth: 1,
    padding: 16, paddingBottom: NAV_CLEARANCE + 14,
  },
  badge: { width: 40, height: 40, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  close: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderRadius: 16, paddingVertical: 11, paddingHorizontal: 13, marginTop: 9 },
  go: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
});
