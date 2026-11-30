import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Dimensions, StyleSheet, Text, View } from 'react-native';
import { Map as MLMap, Camera, GeoJSONSource, Images, Layer } from '@maplibre/maplibre-react-native';
import type { LatLon, Station } from '../data/types';
import type { Theme } from './theme';
import { FUEL_ICON_URI, FUEL_CHEAP_ICON_URI } from './fuelIcons';

export interface MapFitRequest { ne: LatLon; sw: LatLon; tick: number }

interface Props {
  theme: Theme;
  center: LatLon;
  stations: Station[];
  cheapestIds: Set<string>;
  routes: { id: string; geometry: LatLon[] }[];
  trip?: { geometry: LatLon[] } | null;
  sheetMode?: 'collapsed' | 'peek' | 'full';
  onSelectStation?: (s: Station) => void;
  followTick?: number; // puja quan cal recentrar (botó ◎ o cerca)
  fitRequest?: MapFitRequest | null; // ajusta la vista a un traçat
}

/**
 * Mapa natiu. CADA estació és una icona pròpia a les seves coordenades reals:
 * cap clúster, cap recompte. Render natiu per GeoJSON (cercle + preu), que aguanta
 * centenars d'estacions sense views per marcador. Si les etiquetes de preu xoquen,
 * el motor en descarta algunes de text, però el punt de cada estació queda sempre.
 */
export function PriceMap({ theme, center, stations, cheapestIds, routes, trip, sheetMode, onSelectStation, followTick, fitRequest }: Props) {
  const camRef = useRef<any>(null);
  const byId = useMemo(() => new Map(stations.map((s) => [s.id, s])), [stations]);

  // La càmera segueix el centre quan canvia (cerca, recentrar); conserva el zoom de l'usuari.
  useEffect(() => {
    camRef.current?.flyTo?.({ centerCoordinate: [center.lon, center.lat], animationDuration: 500 });
  }, [followTick, center.lat, center.lon]);

  useEffect(() => {
    if (!fitRequest) return;
    const h = Dimensions.get('window').height;
    camRef.current?.fitBounds?.(
      [fitRequest.sw.lon, fitRequest.sw.lat, fitRequest.ne.lon, fitRequest.ne.lat],
      {
        padding: trip
          ? { paddingTop: 170, paddingBottom: 170, paddingLeft: 24, paddingRight: 24 }
          : sheetMode === 'collapsed'
            ? { paddingTop: 170, paddingBottom: 100, paddingLeft: 28, paddingRight: 28 }
            : { paddingTop: 170, paddingBottom: Math.round(h * 0.62), paddingLeft: 28, paddingRight: 28 },
        animationDuration: 600,
      },
    );
  }, [fitRequest?.tick, !!trip]);

  const stationsFC = useMemo(
    () => ({
      type: 'FeatureCollection' as const,
      features: stations.map((s) => ({
        type: 'Feature' as const,
        id: s.id,
        geometry: { type: 'Point' as const, coordinates: [s.lon, s.lat] },
        properties: { sid: s.id, price: s.price.toFixed(3).replace('.', ','), cheap: cheapestIds.has(s.id) ? 1 : 0 },
      })),
    }),
    [stations, cheapestIds],
  );

  // Sense connexió l'estil remot no carrega: fons pla perquè les estacions segueixin visibles
  const [styleFailed, setStyleFailed] = useState(false);
  useEffect(() => setStyleFailed(false), [theme.mapStyle]);
  const fallbackStyle = {
    version: 8,
    sources: {},
    layers: [{ id: 'bg', type: 'background', paint: { 'background-color': theme.bg } }],
  } as const;

  return (
    <View style={StyleSheet.absoluteFill}>
      <MLMap
        style={StyleSheet.absoluteFill}
      mapStyle={styleFailed ? (fallbackStyle as never) : theme.mapStyle}
      onDidFailLoadingMap={() => setStyleFailed(true)}
      attributionPosition={{ top: 150, right: 8 }}
      logo={false}
    >
      <Images images={{ bzPump: FUEL_ICON_URI, bzPumpCheap: FUEL_CHEAP_ICON_URI }} />
      <Camera ref={camRef} initialViewState={{ center: [center.lon, center.lat], zoom: 12.4, padding: { top: 150, bottom: 320 } }} />
      <GeoJSONSource
        id="loc"
        data={{ type: 'Feature', geometry: { type: 'Point', coordinates: [center.lon, center.lat] }, properties: {} }}
      >
        <Layer
          id="locDot"
          type="circle"
          paint={{
            'circle-radius': 7,
            'circle-color': theme.dark ? '#38bdf8' : '#e2633c',
            'circle-stroke-width': 3,
            'circle-stroke-color': '#ffffff',
          }}
        />
      </GeoJSONSource>
      {routes.map((r) =>
        r.geometry.length > 1 ? (
          <GeoJSONSource
            key={r.id}
            id={r.id}
            data={{
              type: 'Feature',
              geometry: { type: 'LineString', coordinates: r.geometry.map((p) => [p.lon, p.lat]) },
              properties: {},
            }}
          >
            <Layer
              id={`${r.id}-line`}
              type="line"
              paint={{ 'line-color': theme.routeLine, 'line-width': 3.5, 'line-dasharray': [2, 2] }}
            />
          </GeoJSONSource>
        ) : null,
      )}
      {trip && trip.geometry.length > 1 ? (
        <GeoJSONSource
          id="trip"
          data={{ type: 'Feature', geometry: { type: 'LineString', coordinates: trip.geometry.map((q) => [q.lon, q.lat]) }, properties: {} }}
        >
          <Layer id="trip-line" type="line" paint={{ 'line-color': theme.accent, 'line-width': 5, 'line-opacity': 0.9 }} />
        </GeoJSONSource>
      ) : null}
      <GeoJSONSource
        id="stations"
        data={stationsFC}
        hitbox={{ top: 22, bottom: 22, left: 22, right: 22 }}
        onPress={(e: any) => {
          const f = e?.nativeEvent?.features?.[0];
          const sid = f?.properties?.sid;
          const st = sid ? byId.get(sid) : null;
          if (st) onSelectStation?.(st);
        }}
      >
        {/* Icona de surtidor a la coordenada exacta de cada estació (asset local: també amb mapa pla offline). */}
        <Layer
          id="stationsDots"
          type="symbol"
          layout={{
            'icon-image': ['case', ['==', ['get', 'cheap'], 1], 'bzPumpCheap', 'bzPump'],
            'icon-size': ['interpolate', ['linear'], ['zoom'], 10, 0.42, 13, 0.55, 16, 0.68],
            'icon-allow-overlap': true,
            'icon-ignore-placement': true,
          }}
        />
        {/* Preu sota la icona; el motor amaga els texts que xoquen, mai la icona. */}
        <Layer
          id="stationsPrices"
          type="symbol"
          layout={{
            'text-font': ['Noto Sans Regular'],
            'text-field': ['get', 'price'],
            'text-size': ['interpolate', ['linear'], ['zoom'], 11, 9.5, 14, 12],
            'text-offset': [0, 1.15],
            'text-anchor': 'top',
            'text-allow-overlap': false,
            'text-optional': true,
          }}
          paint={{
            'text-color': ['case', ['==', ['get', 'cheap'], 1], theme.pillCheapText, theme.text],
            'text-halo-color': theme.card,
            'text-halo-width': 1.6,
          }}
        />
      </GeoJSONSource>
          </MLMap>
      {styleFailed && (
        <View pointerEvents="none" style={[styles.offlineChip, { backgroundColor: theme.pillBg, borderColor: theme.warn }]}>
          <Text style={{ color: theme.warn, fontSize: 11, fontWeight: '700' }}>Mapa no disponible sense connexió</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  offlineChip: {
    position: 'absolute',
    top: '38%',
    alignSelf: 'center',
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
  },
});
