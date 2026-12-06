import React, { useEffect, useState } from 'react';
import { View, Text, TextInput, Pressable, Alert, Keyboard, Platform } from 'react-native';
import type { Theme } from './theme';
import { Icon } from './icons';
import { useStore, stationsFor } from '../state/store';
import { localAverage } from '../data/analysis';
import { loadFills, saveFills, onFillsChanged, consumptionL100, spendByMonth, savings, type Fill } from '../data/fillLog';
import { Chip } from './components';

const num = (s: string) => {
  const v = parseFloat(s.replace(',', '.'));
  return Number.isFinite(v) ? v : NaN;
};
const f1 = (n: number) => n.toFixed(1).replace('.', ',');
const f2 = (n: number) => n.toFixed(2).replace('.', ',');
const MONTHS = ['gen', 'feb', 'març', 'abr', 'maig', 'juny', 'jul', 'ag', 'set', 'oct', 'nov', 'des'];

/** Registre d'ompliments: consum real (l/100 km, dipòsit ple a ple) i despesa per mes. Tot queda al mòbil. */
export function FillLog({ theme }: { theme: Theme }) {
  const [fills, setFills] = useState<Fill[]>([]);
  const [litres, setLitres] = useState('');
  const [eur, setEur] = useState('');
  const [odo, setOdo] = useState('');
  const [full, setFull] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const settings = useStore((s) => s.settings);

  useEffect(() => {
    void loadFills().then(setFills);
    return onFillsChanged(() => void loadFills().then(setFills));
  }, []);

  const persist = (next: Fill[]) => {
    setFills(next);
    void saveFills(next);
  };

  const add = () => {
    const l = num(litres);
    const e = num(eur);
    const o = num(odo);
    if (!(l > 0 && l < 200)) return setErr('Posa els litres (p. ex. 38,5).');
    if (!(e > 0 && e < 1000)) return setErr('Posa l\'import total en euros.');
    if (!(o >= 0)) return setErr('Posa el comptaquilòmetres (km totals).');
    const lastOdo = fills.length ? Math.max(...fills.map((f) => f.odometerKm)) : null;
    if (lastOdo !== null && o < lastOdo) return setErr(`El comptaquilòmetres no pot ser menor que l'últim registre (${Math.round(lastOdo)} km).`);
    setErr(null);
    // Mitjana oficial de la zona en aquest moment: serveix per saber quant t'has estalviat
    const { datasets, location } = useStore.getState();
    const zoneAvg = location ? localAverage(stationsFor(datasets, settings.fuelId), location, 8) ?? undefined : undefined;
    persist(
      [...fills, { id: String(Date.now()), ts: Date.now(), litres: l, totalEur: e, odometerKm: o, full, ...(zoneAvg ? { zoneAvg } : {}) }].sort(
        (a, b) => a.odometerKm - b.odometerKm,
      ),
    );
    setLitres('');
    setEur('');
    setOdo('');
    Keyboard.dismiss();
  };

  const remove = (f: Fill) => {
    const doIt = () => persist(fills.filter((x) => x.id !== f.id));
    if (Platform.OS === 'web') return doIt();
    Alert.alert('Esborrar l\'ompliment?', `${new Date(f.ts).toLocaleDateString('ca-ES')} · ${f1(f.litres)} l · ${f2(f.totalEur)} €`, [
      { text: 'Cancel·la', style: 'cancel' },
      { text: 'Esborra', style: 'destructive', onPress: doIt },
    ]);
  };

  const cons = consumptionL100(fills);
  const months = spendByMonth(fills, 4);
  const sav = savings(fills);
  const input = {
    flex: 1,
    minWidth: 90,
    color: theme.text,
    borderColor: theme.cardBorder,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 14,
    backgroundColor: theme.card,
  } as const;

  return (
    <View style={{ marginTop: 6 }}>
      <Text style={{ color: theme.textSoft, fontSize: 11, marginTop: 2 }}>
        Apunta cada ompliment per veure el consum real i quant gastes al mes. Es guarda només al mòbil.
      </Text>
      <View style={{ flexDirection: 'row', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
        <TextInput value={litres} onChangeText={setLitres} placeholder="Litres" placeholderTextColor={theme.textSoft} keyboardType="decimal-pad" style={input} accessibilityLabel="Litres" />
        <TextInput value={eur} onChangeText={setEur} placeholder="Total €" placeholderTextColor={theme.textSoft} keyboardType="decimal-pad" style={input} accessibilityLabel="Import total en euros" />
        <TextInput value={odo} onChangeText={setOdo} placeholder={fills.length ? `Km (últim ${Math.round(Math.max(...fills.map((f) => f.odometerKm)))})` : 'Km totals'} placeholderTextColor={theme.textSoft} keyboardType="number-pad" style={input} accessibilityLabel="Comptaquilòmetres" />
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8 }}>
        <Chip theme={theme} label={full ? 'Dipòsit ple ✓' : 'Parcial'} on={full} onPress={() => setFull(!full)} />
        <Pressable onPress={add} accessibilityLabel="Afegeix ompliment" style={{ marginLeft: 'auto', backgroundColor: theme.chipOn, borderRadius: 12, paddingHorizontal: 16, paddingVertical: 9 }}>
          <Text style={{ color: theme.accentOn, fontWeight: '800' }}>Afegeix</Text>
        </Pressable>
      </View>
      {err && <Text style={{ color: theme.warn, fontSize: 11.5, marginTop: 6 }}>{err}</Text>}

      {fills.length > 0 && (
        <View style={{ marginTop: 10, borderWidth: 1, borderColor: theme.cardBorder, borderRadius: 14, padding: 12, backgroundColor: theme.card }}>
          <Text style={{ color: theme.text, fontWeight: '800', fontSize: 14 }}>
            {cons !== null ? `Consum real: ${f1(cons)} l/100 km` : 'Consum real: necessito 2 ompliments de dipòsit ple'}
          </Text>
          {cons !== null && Math.abs(cons - settings.consumptionL100) >= 0.3 && (
            <Pressable onPress={() => useStore.getState().setConsumption(Math.round(cons * 10) / 10)} style={{ marginTop: 6 }}>
              <Text style={{ color: theme.accent, fontWeight: '700', fontSize: 12 }}>
                Usa {f1(cons)} l/100 km als càlculs d'estalvi (ara {f1(settings.consumptionL100)})
              </Text>
            </Pressable>
          )}
          {sav.counted > 0 && (
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
              <View style={{ flex: 1, borderRadius: 12, padding: 10, backgroundColor: theme.goldSoft }}>
                <Text style={{ color: theme.textSoft, fontSize: 10.5, fontWeight: '800', letterSpacing: 0.4 }}>{sav.total >= 0 ? 'HAS ESTALVIAT' : 'HAS PAGAT DE MÉS'}</Text>
                <Text style={{ color: theme.gold, fontSize: 19, fontWeight: '800', marginTop: 2 }}>{f2(Math.abs(sav.total))} €</Text>
                <Text style={{ color: theme.textSoft, fontSize: 10.5, marginTop: 1 }}>vs. mitjana de la zona · {sav.counted} omp.</Text>
              </View>
              <View style={{ flex: 1, borderRadius: 12, padding: 10, backgroundColor: theme.surfaceAlt }}>
                <Text style={{ color: theme.textSoft, fontSize: 10.5, fontWeight: '800', letterSpacing: 0.4 }}>AQUEST MES</Text>
                <Text style={{ color: theme.text, fontSize: 19, fontWeight: '800', marginTop: 2 }}>{sav.thisMonth >= 0 ? '' : '−'}{f2(Math.abs(sav.thisMonth))} €</Text>
                <Text style={{ color: theme.textSoft, fontSize: 10.5, marginTop: 1 }}>{sav.avgPaid ? `pagues de mitjana ${sav.avgPaid.toFixed(3).replace('.', ',')} €/l` : ''}</Text>
              </View>
            </View>
          )}
          {months.map((m) => {
            const [y, mo] = m.month.split('-');
            return (
              <Text key={m.month} style={{ color: theme.textSoft, fontSize: 12, marginTop: 4 }}>
                {MONTHS[Number(mo) - 1]} {y}: {f2(m.eur)} € · {f1(m.litres)} l{m.litres > 0 ? ` · ${f2(m.eur / m.litres)} €/l` : ''}
              </Text>
            );
          })}
          <Text style={{ color: theme.textSoft, fontSize: 11, marginTop: 8 }}>Últims registres</Text>
          {[...fills].reverse().slice(0, 4).map((f) => (
            <View key={f.id} style={{ flexDirection: 'row', alignItems: 'center', marginTop: 3 }}>
              <Text style={{ color: theme.text, fontSize: 12, flex: 1 }}>
                {new Date(f.ts).toLocaleDateString('ca-ES')} · {f1(f.litres)} l · {f2(f.totalEur)} € · {Math.round(f.odometerKm)} km{f.full ? '' : ' · parcial'}
              </Text>
              <Pressable onPress={() => remove(f)} hitSlop={10} accessibilityLabel="Esborra ompliment">
                <Icon name="close" size={16} color={theme.textSoft} />
              </Pressable>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}
