import React, { useState } from 'react';
import { View, Text, Pressable, ActivityIndicator } from 'react-native';
import { loadZoneBestDay } from '../data/zoneBestDay';
import type { BestDay } from '../data/bestDay';
import type { FuelProduct } from '../data/types';
import { titleCase } from './components';
import { FadeInView } from './motion';
import { Icon } from './icons';
import type { Theme } from './theme';

/** Targeta «Millor dia per omplir a la zona»: es calcula quan la toques (fa peticions a l'històric). */
export function ZoneBestDayCard({ theme, idMunicipio, municipio, fuel }: { theme: Theme; idMunicipio: string; municipio: string; fuel: FuelProduct }) {
  const [state, setState] = useState<'idle' | 'loading' | 'error' | { result: BestDay | null; days: number }>('idle');
  const [progress, setProgress] = useState(0);
  const run = async () => {
    setState('loading');
    setProgress(0);
    const r = await loadZoneBestDay(idMunicipio, fuel, (d, t) => setProgress(d / t)).catch(() => null);
    setState(r ?? 'error');
  };
  return (
    <View style={{ marginTop: 14, borderRadius: 16, padding: 13, backgroundColor: theme.surfaceAlt }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Icon name="clock" size={18} color={theme.accent} />
        <Text style={{ color: theme.text, fontSize: 14, fontWeight: '800', flex: 1 }}>Millor dia per omplir</Text>
        {state === 'idle' || state === 'error' ? (
          <Pressable onPress={run} hitSlop={8} style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}>
            <Text style={{ color: theme.accent, fontSize: 12.5, fontWeight: '800' }}>{state === 'error' ? 'Torna-ho a provar' : 'Calcula'}</Text>
          </Pressable>
        ) : state === 'loading' ? (
          <ActivityIndicator size="small" color={theme.accent} />
        ) : null}
      </View>
      {state === 'idle' && (
        <Text style={{ color: theme.textSoft, fontSize: 12, marginTop: 5, lineHeight: 17 }}>
          Mira quin dia de la setmana surt més barat a {titleCase(municipio)}, amb els preus oficials de les últimes 4 setmanes.
        </Text>
      )}
      {state === 'loading' && (
        <View style={{ height: 5, borderRadius: 3, backgroundColor: theme.cardBorder, marginTop: 10, overflow: 'hidden' }}>
          <View style={{ height: 5, width: `${Math.round(progress * 100)}%`, backgroundColor: theme.accent }} />
        </View>
      )}
      {state === 'error' && (
        <Text style={{ color: theme.warn, fontSize: 12, marginTop: 5 }}>No s'ha pogut baixar l'històric del Ministeri.</Text>
      )}
      {typeof state === 'object' && (
        <FadeInView dy={6} duration={240}>
          <Text style={{ color: theme.textSoft, fontSize: 12.5, marginTop: 6, lineHeight: 18 }}>
            {state.result ? (
              <>
                A {titleCase(municipio)}, el <Text style={{ color: theme.text, fontWeight: '800' }}>{state.result.day}</Text> surt de mitjana{' '}
                <Text style={{ color: theme.accent, fontWeight: '800' }}>{Math.abs(state.result.diffCts).toFixed(1).replace('.', ',')} c/l</Text> més barat
                (últims {state.result.days} dies, sense comptar la tendència general).
              </>
            ) : (
              `Amb ${state.days} dies de dades, cap dia de la setmana surt clarament més barat a ${titleCase(municipio)} (diferència < 1 c/l). Omple quan et vagi bé.`
            )}
          </Text>
        </FadeInView>
      )}
    </View>
  );
}
