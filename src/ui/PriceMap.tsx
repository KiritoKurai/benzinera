import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Dimensions, StyleSheet, Text, View } from 'react-native';
import { Map as MLMap, Camera, GeoJSONSource, Images, Layer } from '@maplibre/maplibre-react-native';
import type { LatLon, Station } from '../data/types';
import type { Theme } from './theme';
import { FUEL_ICON_URI, FUEL_CHEAP_ICON_URI } from './fuelIcons';
import { titleCase } from './components';

const shortName = (n: string) => {
  const t = titleCase(n).replace(/\s+/g, ' ').trim();
  return t.length > 16 ? `${t.slice(0, 15).replace(/[\s.]+$/, '')}…` : t;
};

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
          ? { paddingTop: 190, paddingBottom: 320, paddingLeft: 36, paddingRight: 36 }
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
        properties: { sid: s.id, name: shortName(s.rotulo || ''), price: s.price.toFixed(3).replace('.', ','), sort: Math.round(s.price * 1000), cheap: cheapestIds.has(s.id) ? 1 : 0 },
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
              beforeId="stationsNamesCheap"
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
          <Layer id="trip-line" beforeId="stationsNamesCheap" type="line" paint={{ 'line-color': theme.accent, 'line-width': 5, 'line-opacity': 0.9 }} layout={{ 'line-cap': 'round', 'line-join': 'round' }} />
        </GeoJSONSource>
      ) : null}
      {trip && trip.geometry.length > 1 ? (
        <GeoJSONSource
          id="tripEnd"
          data={{ type: 'Feature', geometry: { type: 'Point', coordinates: [trip.geometry[trip.geometry.length - 1].lon, trip.geometry[trip.geometry.length - 1].lat] }, properties: {} }}
        >
          <Layer
            id="tripEndDot"
            beforeId="stationsNamesCheap"
            type="circle"
            paint={{ 'circle-radius': 9, 'circle-color': theme.accent, 'circle-stroke-width': 3, 'circle-stroke-color': '#ffffff' }}
          />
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
        {/* Nom (zoom >= 12) en capa pròpia SOTA la del preu: el preu sempre guanya la col·lisió i les més barates passen primer (sort-key). */}
        <Layer
          id="stationsNamesCheap"
          type="symbol"
          minzoom={12}
          maxzoom={13}
          filter={['==', ['get', 'cheap'], 1]}
          layout={{
            'text-font': ['Noto Sans Bold'],
            'text-field': ['get', 'name'],
            'text-size': ['interpolate', ['linear'], ['zoom'], 12, 9.5, 14, 11, 17, 12.5],
            'text-offset': [0, -1.6],
            'text-anchor': 'bottom',
            'text-max-width': 8,
            'symbol-sort-key': ['get', 'sort'],
            'text-allow-overlap': false,
            'text-padding': 5,
            'text-optional': true,
          }}
          paint={{
            'text-color': theme.dark ? '#b8c7d9' : '#475569',
            'text-halo-color': theme.dark ? '#08121e' : '#ffffff',
            'text-halo-width': 2,
          }}
        />
        <Layer
          id="stationsNames"
          type="symbol"
          minzoom={13}
          layout={{
            'text-font': ['Noto Sans Bold'],
            'text-field': ['get', 'name'],
            'text-size': ['interpolate', ['linear'], ['zoom'], 12, 9.5, 14, 11, 17, 12.5],
            'text-offset': [0, -1.6],
            'text-anchor': 'bottom',
            'text-max-width': 8,
            'symbol-sort-key': ['get', 'sort'],
            'text-allow-overlap': false,
            'text-padding': 5,
            'text-optional': true,
          }}
          paint={{
            'text-color': theme.dark ? '#b8c7d9' : '#475569',
            'text-halo-color': theme.dark ? '#08121e' : '#ffffff',
            'text-halo-width': 2,
          }}
        />
        {/* Preu (i nom a partir de zoom 13) sota la icona. Les més barates guanyen les col·lisions (sort-key); el motor amaga el text que xoca, mai la icona. */}
        <Layer
          id="stationsPrices"
          type="symbol"
          minzoom={11}
          layout={{
            'text-font': ['Noto Sans Bold'],
            'text-field': ['get', 'price'],
            'text-size': ['interpolate', ['linear'], ['zoom'], 11, 10, 14, 12, 17, 13.5],
            'text-offset': [0, 1.5],
            'text-anchor': 'top',
            'text-max-width': 9,
            'text-line-height': 1.1,
            'symbol-sort-key': ['get', 'sort'],
            'text-allow-overlap': false,
            'text-padding': 5,
            'text-optional': true,
          }}
          paint={{
            'text-color': ['case', ['==', ['get', 'cheap'], 1], theme.dark ? '#5eead4' : '#0b6b4f', theme.text],
            'text-halo-color': theme.dark ? '#08121e' : '#ffffff',
            'text-halo-width': 2,
          }}
        />
        {/* Icona de surtidor a la coordenada exacta de cada estació (asset local: també amb mapa pla offline). */}
        <Layer
          id="stationsDots"
          type="symbol"
          layout={{
            'icon-image': ['case', ['==', ['get', 'cheap'], 1], 'bzPumpCheap', 'bzPump'],
            'icon-size': ['interpolate', ['linear'], ['zoom'], 10, 0.42, 13, 0.55, 16, 0.68],
            'icon-allow-overlap': true,
            'icon-ignore-placement': false,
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
