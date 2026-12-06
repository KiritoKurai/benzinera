import { enableAlerts, disableAlerts } from '../data/alerts';
import { FillLog } from './FillLog';
import { BackupSection } from './BackupSection';
import React, { useState } from 'react';
import { View, Text, Pressable, ScrollView, StyleSheet, TextInput, Platform, ActivityIndicator, Alert, Keyboard } from 'react-native';
import { NAV_CLEARANCE } from './BottomNav';
import { useStore } from '../state/store';
import { THEMES, type Theme, ACCENTS } from './theme';
import { COMMON_FUELS } from '../data/fuelCatalog';
import { DISCOUNT_CATALOG, offerStatus, savedStatus } from '../data/discounts';
import { checkAllWatchable, type SourceCheck } from '../data/sourceWatch';
import { changedPrograms } from '../state/store';
import { Chip, Toggle } from './components';
import { Icon } from './icons';
import { Pop } from './motion';

export function SettingsScreen({ theme }: { theme: Theme }) {
  const { settings, discounts, sourceChecks } = useStore();
  const [alertErr, setAlertErr] = useState<string | null>(null);
  const [customProgram, setCustomProgram] = useState('');
  const [customRotulo, setCustomRotulo] = useState('');
  const [customCts, setCustomCts] = useState('');
  const [customKind, setCustomKind] = useState<'instant' | 'saldo'>('instant');
  const [customErr, setCustomErr] = useState<string | null>(null);
  const [alertBusy, setAlertBusy] = useState(false);
  const [thrText, setThrText] = useState(() => (settings.alertThreshold ? settings.alertThreshold.toFixed(3).replace('.', ',') : ''));
  const confirmRemoveDiscount = (id: string, program: string) => {
    const doIt = () => useStore.getState().removeDiscount(id);
    if (Platform.OS === 'web') return doIt();
    Alert.alert('Treure el descompte?', `«${program}» deixarà d'aplicar-se als preus.`, [
      { text: 'Cancel·la', style: 'cancel' },
      { text: 'Treu', style: 'destructive', onPress: doIt },
    ]);
  };
  const [updBusy, setUpdBusy] = useState(false);
  const [updMsg, setUpdMsg] = useState<string | null>(null);
  const [srcBusy, setSrcBusy] = useState(false);
  const [srcDone, setSrcDone] = useState(false);
  const checkSources = async () => {
    setSrcBusy(true);
    setSrcDone(false);
    try {
      await checkAllWatchable((c) => useStore.getState().setSourceCheck(c));
    } finally {
      setSrcBusy(false);
      setSrcDone(true);
    }
  };
  const checkUpdate = async () => {
    setUpdBusy(true);
    setUpdMsg(null);
    try {
      const Updates = await import('expo-updates');
      const r = await Updates.checkForUpdateAsync();
      if (r.isAvailable) {
        await Updates.fetchUpdateAsync();
        setUpdMsg('Nova versió baixada. Reiniciant…');
        await Updates.reloadAsync();
      } else {
        setUpdMsg('Ja tens la darrera versió publicada.');
      }
    } catch {
      setUpdMsg('No es poden cercar actualitzacions en aquest entorn.');
    } finally {
      setUpdBusy(false);
    }
  };

  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 16, paddingTop: 30, paddingBottom: NAV_CLEARANCE + 60 }} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
      <Text style={[styles.h1, { color: theme.text }]}>Ajustos</Text>

      <Text style={[styles.h2, { color: theme.text }]}>Disseny</Text>
      <View style={{ flexDirection: 'row', gap: 10, marginTop: 8 }}>
        {(Object.keys(THEMES) as ('A' | 'B')[]).map((id) => {
          const t = THEMES[id];
          const on = settings.themeId === id;
          return (
            <Pressable
              key={id}
              onPress={() => useStore.getState().setTheme(id)}
              style={({ pressed }) => [styles.themeCard, { backgroundColor: t.bg, borderColor: on ? theme.accent : theme.cardBorder, borderWidth: on ? 2 : 1, transform: [{ scale: pressed ? 0.97 : 1 }] }]}
              accessibilityState={{ selected: on }}
            >
              {/* mini vista prèvia: una fila de preu tal com es veurà */}
              <View style={{ backgroundColor: t.card, borderRadius: 12, padding: 9, borderWidth: 1, borderColor: t.cardBorder }}>
                <View style={{ height: 6, width: '58%', borderRadius: 3, backgroundColor: t.textSoft, opacity: 0.5 }} />
                <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 7 }}>
                  <View style={{ height: 5, width: '40%', borderRadius: 3, backgroundColor: t.textSoft, opacity: 0.3, flex: 1 }} />
                  <Text style={{ color: t.accent, fontWeight: '800', fontSize: 13, marginLeft: 8 }}>1,459</Text>
                </View>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 10 }}>
                <Text style={{ color: t.text, fontWeight: '800', fontSize: 14, flex: 1 }}>{t.name}</Text>
                {on && <Pop trigger={on}><View style={{ width: 20, height: 20, borderRadius: 10, backgroundColor: theme.accent, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: theme.accentOn, fontSize: 11, fontWeight: '900' }}>✓</Text></View></Pop>}
              </View>
            </Pressable>
          );
        })}
      </View>

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 14 }}>
        <Text style={{ color: theme.text, fontWeight: '700', fontSize: 13, flex: 1 }}>Automàtic (clar de dia, nit de nit)</Text>
        <Toggle theme={theme} value={!!settings.themeAuto} onChange={(v) => useStore.getState().setThemeAuto(v)} label="Tema automàtic" />
      </View>

      <Text style={[styles.h2, { color: theme.text }]}>Accent</Text>
      <Text style={{ color: theme.textSoft, fontSize: 12.5, marginTop: 3 }}>Toca el seleccionat per tornar al color del tema.</Text>
      <View style={{ flexDirection: 'row', gap: 10, marginTop: 10, flexWrap: 'wrap' }}>
        {ACCENTS.map((a) => {
          const on = settings.accentId === a.id;
          return (
            <Pressable
              key={a.id}
              onPress={() => useStore.getState().setAccent(settings.accentId === a.id ? undefined : a.id)}
              accessibilityLabel={`Accent ${a.name}`}
              accessibilityState={{ selected: on }}
              style={({ pressed }) => ({ alignItems: 'center', transform: [{ scale: pressed ? 0.9 : 1 }] })}
            >
              <View style={{ width: 42, height: 42, borderRadius: 21, borderWidth: 2, borderColor: on ? (theme.dark ? a.onDark : a.color) : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
                <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: theme.dark ? a.onDark : a.color, alignItems: 'center', justifyContent: 'center' }}>
                  {on && <Pop trigger={on}><Text style={{ color: '#fff', fontWeight: '900', fontSize: 14 }}>✓</Text></Pop>}
                </View>
              </View>
              <Text style={{ color: theme.textSoft, fontSize: 10, textAlign: 'center', marginTop: 4 }}>{a.name}</Text>
            </Pressable>
          );
        })}
      </View>

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 16 }}>
        <View style={{ flex: 1 }}>
          <Text style={{ color: theme.text, fontWeight: '700', fontSize: 13 }}>Fons viu</Text>
          <Text style={{ color: theme.textSoft, fontSize: 11, marginTop: 1 }}>Llums càlides en moviment darrere les pantalles (fora del mapa)</Text>
        </View>
        <Toggle theme={theme} value={!!settings.livingBg} onChange={(v) => useStore.getState().setLivingBg(v)} label="Fons viu" />
      </View>

      <Text style={[styles.h2, { color: theme.text }]}>Combustible per defecte</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 8, gap: 0 }}>
        {COMMON_FUELS.map((f) => (
          <View key={f.id} style={{ marginBottom: 6 }}>
            <Chip theme={theme} label={f.name} on={f.id === settings.fuelId} onPress={() => useStore.getState().setFuel(f.id)} />
          </View>
        ))}
      </View>

      <Text style={[styles.h2, { color: theme.text }]}>Els meus descomptes</Text>
      <Text style={{ color: theme.textSoft, fontSize: 11, marginTop: 2 }}>
        Per comparar el preu real. "Immediat" resta del preu que pagues ara; "saldo" s'acumula per a futures compres (p. ex. Waylet) i es mostra a part.
      </Text>
      {discounts.map((d) => (
        <View key={d.id} style={[styles.discRow, { borderColor: theme.cardBorder, backgroundColor: theme.card }]}>
          <View style={{ flex: 1 }}>
            <Text style={{ color: theme.text, fontWeight: '700', fontSize: 13 }}>{d.program}</Text>
            <Text style={{ color: theme.textSoft, fontSize: 11 }}>
              {d.rotuloMatch.split('|').join(' / ')} · {(d.valueType ?? 'cts') === 'pct' ? `${d.ctsPerL} %` : `${d.ctsPerL} c/l`} · {d.kind === 'saldo' ? 'saldo' : 'immediat'}
            </Text>
            {changedPrograms(sourceChecks).has(d.program) && !d.personal ? (
              <Text style={{ color: theme.warn, fontSize: 9.5, marginTop: 2, fontWeight: '700' }}>
                {'LA FONT HA CANVIAT des de la revisió: sense confirmar i EXCLÒS del càlcul. Torna-lo a afegir per confirmar l\'import.'}
              </Text>
            ) : (
            <Text style={{ color: savedStatus(d) === 'expired' ? theme.warn : theme.textSoft, fontSize: 9.5, marginTop: 2 }}>
              {savedStatus(d) === 'expired'
                ? 'CADUCAT: ja no s\'aplica. Elimina\'l o actualitza\'l.'
                : savedStatus(d) === 'review'
                  ? `A reconfirmar: la font es va verificar fa molt (${d.lastVerified}). NO s'aplica fins que el tornis a afegir amb dada nova.`
                  : savedStatus(d) === 'personal'
                    ? `Import personal no verificat${d.addedAt ? ` · afegit el ${d.addedAt.slice(0, 10).split('-').reverse().join('/')}` : ''}.`
                    : `Vigent · font verificada ${d.lastVerified!.split('-').reverse().join('/')}`}
            </Text>
            )}
          </View>
          <Pressable onPress={() => confirmRemoveDiscount(d.id, d.program)} hitSlop={10} accessibilityLabel={`Treu ${d.program}`}>
            <Icon name="close" size={17} color={theme.textSoft} />
          </Pressable>
        </View>
      ))}
      <Text style={{ color: theme.textSoft, fontSize: 11.5, marginTop: 10, fontWeight: '700' }}>Catàleg de programes (Espanya):</Text>
      {DISCOUNT_CATALOG.filter((o) => !discounts.some((d) => d.program === o.program) && offerStatus(o) !== 'expired' && (offerStatus(o) === 'current' || o.informational || o.defaultValue === 0)).map((o) => {
        const st = offerStatus(o);
        const val = o.defaultValue > 0 ? (o.valueType === 'pct' ? `${o.defaultValue} %` : `${o.defaultValue} c/l`) : null;
        return (
          <View key={o.id} style={[styles.discRow, { borderColor: theme.cardBorder, backgroundColor: theme.card, alignItems: 'flex-start' }]}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: theme.text, fontWeight: '700', fontSize: 13 }}>{o.program}</Text>
              <Text style={{ color: theme.textSoft, fontSize: 11, marginTop: 1 }}>
                {val ? `${val} · ` : ''}{o.kind === 'saldo' ? 'saldo' : 'immediat'}
                {o.informational ? ' · sense import fix' : ''}
                {st === 'review' ? ' · A REVISAR' : ''}
              </Text>
              <Text style={{ color: theme.textSoft, fontSize: 10.5, marginTop: 3 }}>{o.note}</Text>
              {o.conditions && (
                <Text style={{ color: theme.textSoft, fontSize: 10, marginTop: 2, fontStyle: 'italic' }}>Condicions: {o.conditions}</Text>
              )}
              <Text style={{ color: theme.textSoft, fontSize: 9.5, marginTop: 3 }}>
                Font: {o.sourceUrl.replace(/^https?:\/\//, '').split('/')[0]}{o.sourceAsOf ? ` · la font diu: ${o.sourceAsOf.split('-').reverse().join('/')}` : ''} · verificat per nosaltres: {o.lastVerified.split('-').reverse().join('/')}
              </Text>
            </View>
            {!o.informational && o.defaultValue > 0 && (
              <Pressable
                style={{ backgroundColor: theme.chipOn, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6, marginLeft: 8 }}
                onPress={() =>
                  useStore.getState().addDiscount({
                    id: `d${Date.now()}`,
                    program: o.program,
                    rotuloMatch: o.rotuloMatch,
                    ctsPerL: o.defaultValue,
                    valueType: o.valueType,
                    kind: o.kind,
                    note: o.note,
                    sourceUrl: o.sourceUrl,
                    lastVerified: o.lastVerified,
                    expiresAt: o.expiresAt,
                    addedAt: new Date().toISOString(),
                  })
                }
              >
                <Text style={{ color: theme.chipOnText, fontWeight: '800', fontSize: 11 }}>Afegeix</Text>
              </Pressable>
            )}
          </View>
        );
      })}
      <Text style={{ color: theme.textSoft, fontSize: 10.5, marginTop: 6 }}>
        El catàleg es revisa a mà amb fonts oficials: cada programa porta la seva font i data de verificació, i els que caduquen desapareixen sols. Res s'activa sense que tu l'afegeixis; l'import real depèn del teu nivell, confirma'l a l'app del programa. Els preus de les estacions, en canvi, s'actualitzen sols del Ministeri.
      </Text>
      <Text style={{ color: theme.textSoft, fontSize: 10, marginTop: 4 }}>
        Última revisió del catàleg: {DISCOUNT_CATALOG.map((o) => o.lastVerified).sort().reverse()[0].split('-').reverse().join('/')}. Les novetats arriben amb les actualitzacions de l'app; no hi ha connexió en directe amb els programes.
      </Text>
      <Text style={{ color: theme.textSoft, fontSize: 11.5, marginTop: 12, fontWeight: '700' }}>O un de personalitzat:</Text>
      <View style={{ flexDirection: 'row', gap: 6, marginTop: 6 }}>
        <TextInput
          style={[styles.input, { flex: 1.4, color: theme.text, borderColor: theme.cardBorder, backgroundColor: theme.card }]}
          placeholder="Nom (p. ex. Targeta X)"
          placeholderTextColor={theme.textSoft}
          value={customProgram}
          onChangeText={setCustomProgram}
        />
        <TextInput
          style={[styles.input, { flex: 1, color: theme.text, borderColor: theme.cardBorder, backgroundColor: theme.card }]}
          placeholder="Ròtul (CEPSA)"
          placeholderTextColor={theme.textSoft}
          value={customRotulo}
          onChangeText={setCustomRotulo}
          autoCapitalize="characters"
        />
      </View>
      <View style={{ flexDirection: 'row', gap: 6, marginTop: 6, alignItems: 'center' }}>
        <TextInput
          style={[styles.input, { width: 70, color: theme.text, borderColor: theme.cardBorder, backgroundColor: theme.card }]}
          placeholder="c/l"
          placeholderTextColor={theme.textSoft}
          value={customCts}
          onChangeText={setCustomCts}
          keyboardType="decimal-pad"
        />
        <Chip theme={theme} label="Immediat" on={customKind === 'instant'} onPress={() => setCustomKind('instant')} />
        <Chip theme={theme} label="Saldo" on={customKind === 'saldo'} onPress={() => setCustomKind('saldo')} />
        <Pressable
          style={[styles.addBtn, { backgroundColor: theme.chipOn }]}
          onPress={() => {
            const cts = Number(customCts.replace(',', '.'));
            if (!customProgram.trim()) return setCustomErr('Posa un nom al descompte.');
            if (!customRotulo.trim()) return setCustomErr('Indica el ròtul de la benzinera (p. ex. CEPSA).');
            if (!Number.isFinite(cts) || cts <= 0 || cts > 100) return setCustomErr('Indica els cèntims per litre (p. ex. 5).');
            setCustomErr(null);
            Keyboard.dismiss();
            useStore.getState().addDiscount({
              id: `d${Date.now()}`,
              program: customProgram.trim(),
              rotuloMatch: customRotulo.trim().toUpperCase(),
              ctsPerL: cts,
              valueType: 'cts',
              kind: customKind,
              personal: true,
              addedAt: new Date().toISOString(),
            });
            setCustomProgram(''); setCustomRotulo(''); setCustomCts('');
          }}
        >
          <Text style={{ color: theme.chipOnText, fontWeight: '800', fontSize: 13 }}>Afegeix</Text>
        </Pressable>
      </View>
      {customErr && <Text style={{ color: theme.warn, fontSize: 12, marginTop: 6 }}>{customErr}</Text>}

      <Text style={[styles.h2, { color: theme.text }]}>Càlcul d'estalvi</Text>
      <Text style={{ color: theme.textSoft, fontSize: 11, marginTop: 2 }}>
        Els litres que omples habitualment, per calcular el cost del dipòsit i l'estalvi dels suggeriments. L'estalvi net descompta una estimació del desviament (consum de sota).
      </Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 8 }}>
        <Text style={{ color: theme.text, fontSize: 12.5, flex: 1 }}>Dipòsit / ompliment habitual</Text>
        {[30, 40, 50].map((l) => (
          <Chip key={l} theme={theme} label={`${l} l`} on={settings.fillLitres === l} onPress={() => useStore.getState().setFill(l)} />
        ))}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
        <Text style={{ color: theme.text, fontSize: 12.5, flex: 1 }}>Consum del cotxe (per calcular l'estalvi net)</Text>
        {[5, 6, 7, 8, 9].map((c) => (
          <Chip key={c} theme={theme} label={`${c} l`} on={settings.consumptionL100 === c} onPress={() => useStore.getState().setConsumption(c)} />
        ))}
      </View>
      <Text style={{ color: theme.textSoft, fontSize: 11, marginTop: 2 }}>Litres cada 100 km. Per defecte 7; és una estimació fins que registris ompliments reals.</Text>

      <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 18, gap: 12 }}>
        <View style={{ flex: 1 }}>
          <Text style={{ color: theme.text, fontSize: 13.5, fontWeight: '700' }}>Benzineres de venda restringida</Text>
          <Text style={{ color: theme.textSoft, fontSize: 11.5, marginTop: 2, lineHeight: 16 }}>
            Cooperatives i estacions només per a socis o professionals. Per defecte s'amaguen perquè no hi pot posar qualsevol.
          </Text>
        </View>
        <Toggle theme={theme} value={!!settings.showRestricted} onChange={(v) => useStore.getState().setShowRestricted(v)} label="Mostra les de venda restringida" />
      </View>

      <Text style={[styles.h2, { color: theme.text }]}>Alertes de baixada de preu</Text>
      <Text style={{ color: theme.textSoft, fontSize: 11, marginTop: 2 }}>
        T'avisem quan una benzinera favorita (★) baixa el preu 1 c/l o més. Android les comprova en segon pla cada hora aproximadament, no és instantani, i l'estalvi de bateria pot endarrerir-les. Només funciona amb favorites del combustible triat.
      </Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 8 }}>
        <Chip
          theme={theme}
          label={alertBusy ? 'Un moment…' : settings.alertsOn ? 'Alertes activades ✓' : 'Activa les alertes'}
          on={!!settings.alertsOn}
          onPress={async () => {
            if (alertBusy) return;
            setAlertBusy(true);
            try {
            if (settings.alertsOn) {
              await disableAlerts();
              useStore.getState().setAlertsOn(false);
              setAlertErr(null);
            } else {
              const e = await enableAlerts();
              setAlertErr(e);
              if (!e) useStore.getState().setAlertsOn(true);
            }
            } finally {
              setAlertBusy(false);
            }
          }}
        />
      </View>
      {alertErr && <Text style={{ color: theme.warn, fontSize: 11.5, marginTop: 6 }}>{alertErr}</Text>}
      {settings.alertsOn && (
        <View style={{ marginTop: 12, gap: 12 }}>
          <View>
            <Text style={{ color: theme.text, fontSize: 13.5, fontWeight: '700' }}>Avisa'm quan una favorita baixi de…</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6 }}>
              <TextInput
                style={[styles.input, { width: 96, color: theme.text, borderColor: theme.cardBorder, backgroundColor: theme.card, textAlign: 'center' }]}
                placeholder="1,450"
                placeholderTextColor={theme.textSoft}
                keyboardType="decimal-pad"
                value={thrText}
                onChangeText={setThrText}
                onEndEditing={() => {
                  const v = Number(thrText.replace(',', '.'));
                  if (thrText.trim() === '') useStore.getState().setAlertThreshold(undefined);
                  else if (Number.isFinite(v) && v > 0.5 && v < 4) useStore.getState().setAlertThreshold(Math.round(v * 1000) / 1000);
                  else setThrText(settings.alertThreshold ? settings.alertThreshold.toFixed(3).replace('.', ',') : '');
                }}
              />
              <Text style={{ color: theme.textSoft, fontSize: 13 }}>€/l</Text>
              {settings.alertThreshold ? (
                <Pressable onPress={() => { setThrText(''); useStore.getState().setAlertThreshold(undefined); }} hitSlop={8}>
                  <Text style={{ color: theme.accent, fontSize: 12.5, fontWeight: '700' }}>Treu el límit</Text>
                </Pressable>
              ) : null}
            </View>
            <Text style={{ color: theme.textSoft, fontSize: 11, marginTop: 4 }}>Deixa-ho buit per rebre només els avisos de baixada.</Text>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: theme.text, fontSize: 13.5, fontWeight: '700' }}>«Avui és bon dia per omplir»</Text>
              <Text style={{ color: theme.textSoft, fontSize: 11.5, marginTop: 2, lineHeight: 16 }}>
                Un avís al dia com a molt, quan les teves favorites estan 2 c/l o més per sota de la mitjana de la setmana.
              </Text>
            </View>
            <Toggle theme={theme} value={settings.alertGoodDay !== false} onChange={(v) => useStore.getState().setAlertGoodDay(v)} label="Avís de bon dia per omplir" />
          </View>
        </View>
      )}

      <Text style={[styles.h2, { color: theme.text }]}>Còpia de seguretat</Text>
      <BackupSection theme={theme} />

      <Text style={[styles.h2, { color: theme.text }]}>Registre d'ompliments</Text>
      <FillLog theme={theme} />

      <Text style={[styles.h2, { color: theme.text }]}>Radi del mapa i la llista</Text>
      <Text style={{ color: theme.textSoft, fontSize: 11, marginTop: 2 }}>La targeta "a prop teu" sempre mira 8 km; aquest radi és per veure més lluny al mapa.</Text>
      <View style={{ flexDirection: 'row', marginTop: 8 }}>
        {[10, 25, 50].map((r) => (
          <Chip
            key={r}
            theme={theme}
            label={`${r} km`}
            on={settings.radiusKm === r}
            onPress={() => useStore.getState().setRadius(r)}
          />
        ))}
      </View>

      {Platform.OS !== 'web' && (
        <>
          <Text style={[styles.h2, { color: theme.text }]}>Actualitzacions</Text>
          <Text style={{ color: theme.textSoft, fontSize: 11, marginTop: 2 }}>
            Les novetats del catàleg de descomptes i les millores de l'app arriben com a actualització ràpida: sense reinstal·lar res. L'app també ho comprova sola en obrir-se.
          </Text>
          <Pressable
            style={[styles.addBtn, { backgroundColor: theme.chipOn, opacity: updBusy ? 0.5 : 1 }]}
            disabled={updBusy}
            onPress={checkUpdate}
          >
            <Text style={{ color: theme.chipOnText, fontWeight: '800', fontSize: 14 }}>
              {updBusy ? 'Comprovant…' : 'Cerca actualitzacions'}
            </Text>
          </Pressable>
          {updBusy && <ActivityIndicator color={theme.accent} style={{ marginTop: 8 }} />}
          {updMsg && <Text style={{ color: theme.textSoft, fontSize: 11.5, marginTop: 8 }}>{updMsg}</Text>}

          <Pressable
            style={[styles.addBtn, { backgroundColor: 'transparent', borderWidth: 1, borderColor: theme.cardBorder, opacity: srcBusy ? 0.5 : 1 }]}
            disabled={srcBusy}
            onPress={checkSources}
          >
            <Text style={{ color: theme.text, fontWeight: '700', fontSize: 13 }}>
              {srcBusy ? 'Comprovant fonts…' : 'Comprova si les fonts dels descomptes han canviat'}
            </Text>
          </Pressable>
          {srcBusy && <ActivityIndicator color={theme.accent} style={{ marginTop: 8 }} />}
          {(srcDone || Object.keys(sourceChecks).length > 0) && (
            <View style={{ marginTop: 8 }}>
              {DISCOUNT_CATALOG.map((o) => {
                const c = sourceChecks[o.id];
                const txt = !o.watch
                  ? `verificació no disponible des de l'app (font bloquejada o dinàmica); es manté la revisió del ${o.lastVerified.split('-').reverse().join('/')}`
                  : !c
                    ? 'no comprovada encara'
                    : c.result === 'same'
                      ? `sense canvis detectats (comprovat ${new Date(c.at).toLocaleString('ca-ES')})`
                      : c.result === 'changed'
                        ? `LA FONT HA CANVIAT des de la revisió del ${o.lastVerified.split('-').reverse().join('/')}: confirma l'import a l'app del programa`
                        : `verificació no disponible ara (no s'ha pogut baixar la font); es manté la revisió del ${o.lastVerified.split('-').reverse().join('/')}`;
                return (
                  <Text key={o.id} style={{ color: c?.result === 'changed' ? theme.accent : theme.textSoft, fontSize: 10.5, marginTop: 3 }}>
                    {o.program}: {txt}
                  </Text>
                );
              })}
              <Text style={{ color: theme.textSoft, fontSize: 9.5, marginTop: 6 }}>
                Això detecta si la pàgina oficial ha canviat; no llegeix imports nous ni renova la verificació. Si una oferta desada té la font canviada, deixa d'aplicar-se fins que la reconfirmis.
              </Text>
            </View>
          )}
        </>
      )}

      <Text style={[styles.h2, { color: theme.text }]}>Dades i privacitat</Text>
      <Text style={{ color: theme.textSoft, fontSize: 12, lineHeight: 18 }}>
        Preus: registre oficial del Ministeri d'Indústria (Geoportal de Gasolineres), actualitzat al llarg del dia.{'\n'}
        Mapa: © OpenStreetMap © OpenMapTiles · OpenFreeMap.{'\n'}
        Rutes: OSRM (demo) · Cerca d'adreces: Nominatim (OSM).{'\n\n'}
        Dades DESADES: ubicació actual, rutes, favorits, descomptes i historial de preus es guarden només al mòbil; no hi ha compte ni servidor propi. L'historial comença el primer dia d'ús: les estadístiques es construeixen amb dades reals recollides per l'app, mai inventades.{'\n\n'}
        Dades TRANSMESES a serveis externs en cada consulta (peticions puntuals; cada servei pot registrar la petició segons la seva política):{'\n'}
        · Preus: es baixa la província sencera del registre del Ministeri; el servidor no rep la teva posició exacta, com a molt dedueix la província.{'\n'}
        · Mapa: el servidor de tiles (OpenFreeMap) veu la zona que mires, com qualsevol visor de mapes.{'\n'}
        · Cerca d'adreces: el text escrit va a Nominatim (OpenStreetMap).{'\n'}
        · Rutes: l'origen i la destinació van al servidor de rutes (OSRM) per calcular el traçat.{'\n'}
        · Comprovació de fonts de descomptes: l'app baixa les pàgines públiques oficials dels programes, sense compte; cada web veu una visita normal (amb la IP de la connexió), sense cap dada teva.
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  h1: { fontSize: 28, fontWeight: '800', letterSpacing: -0.6 },
  h2: { fontSize: 16, fontWeight: '800', marginTop: 28, letterSpacing: -0.2 },
  themeCard: { flex: 1, borderRadius: 18, padding: 14 },
  discRow: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderRadius: 16, padding: 12, marginTop: 8 },
  input: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 9, fontSize: 13.5 },
  addBtn: { borderRadius: 12, paddingHorizontal: 15, paddingVertical: 10, alignItems: 'center' },
});
