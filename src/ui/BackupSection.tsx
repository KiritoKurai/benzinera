import React, { useState } from 'react';
import { View, Text, TextInput, Share, Alert, Platform, Keyboard } from 'react-native';
import { useStore } from '../state/store';
import { buildBackup, parseBackup, restoreFills } from '../data/backup';
import { Button } from './components';
import { FadeInView } from './motion';
import type { Theme } from './theme';

/** Exportar (full de compartir: Drive, correu…) i restaurar enganxant el text de la còpia. */
export function BackupSection({ theme }: { theme: Theme }) {
  const [importing, setImporting] = useState(false);
  const [text, setText] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const exportIt = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const st = useStore.getState();
      const json = await buildBackup({ settings: st.settings, routes: st.routes, favorites: st.favorites, discounts: st.discounts });
      await Share.share({ title: 'Còpia de PumpDown', message: json });
    } catch {
      setMsg({ ok: false, text: "No s'ha pogut crear la còpia." });
    } finally {
      setBusy(false);
    }
  };

  const doRestore = async () => {
    const r = parseBackup(text);
    if ('error' in r) return setMsg({ ok: false, text: r.error });
    const apply = async () => {
      await restoreFills(r.data.fills);
      useStore.getState().restoreBackup(r.data);
      Keyboard.dismiss();
      setText('');
      setImporting(false);
      setMsg({
        ok: true,
        text: `Restaurat: ${r.data.routes.length} rutes, ${r.data.favorites.length} favorites, ${r.data.discounts.length} descomptes i ${r.data.fills.length} ompliments.`,
      });
    };
    const summary = `${r.data.routes.length} rutes, ${r.data.favorites.length} favorites, ${r.data.discounts.length} descomptes i ${r.data.fills.length} ompliments. Substituirà el que tens ara.`;
    if (Platform.OS === 'web') return apply();
    Alert.alert('Restaurar la còpia?', summary, [
      { text: 'Cancel·la', style: 'cancel' },
      { text: 'Restaura', style: 'destructive', onPress: () => void apply() },
    ]);
  };

  return (
    <View>
      <Text style={{ color: theme.textSoft, fontSize: 12, marginTop: 3, lineHeight: 17 }}>
        Rutes, favorites, descomptes, ompliments i ajustos. Desa-la a Drive, al correu o on vulguis, i si canvies de mòbil l'enganxes aquí.
      </Text>
      <View style={{ flexDirection: 'row', gap: 10, marginTop: 10 }}>
        <Button theme={theme} label="Exporta" kind="primary" small busy={busy} onPress={exportIt} style={{ flex: 1 }} />
        <Button
          theme={theme}
          label={importing ? 'Cancel·la' : 'Restaura'}
          kind={importing ? 'ghost' : 'secondary'}
          small
          onPress={() => {
            setImporting((v) => !v);
            setMsg(null);
          }}
          style={{ flex: 1 }}
        />
      </View>
      {importing && (
        <FadeInView dy={-6} duration={200}>
          <TextInput
            multiline
            value={text}
            onChangeText={setText}
            placeholder="Enganxa aquí el text de la còpia"
            placeholderTextColor={theme.textSoft}
            style={{ marginTop: 10, minHeight: 90, maxHeight: 160, borderWidth: 1, borderRadius: 12, borderColor: theme.cardBorder, backgroundColor: theme.card, color: theme.text, padding: 10, fontSize: 12, textAlignVertical: 'top' }}
          />
          <Button theme={theme} label="Restaura aquesta còpia" small disabled={!text.trim()} onPress={doRestore} style={{ marginTop: 8 }} />
        </FadeInView>
      )}
      {msg && <Text style={{ color: msg.ok ? theme.accent : theme.warn, fontSize: 12.5, marginTop: 8, fontWeight: '600' }}>{msg.text}</Text>}
    </View>
  );
}
