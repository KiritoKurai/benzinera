import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Map, Camera, Marker, GeoJSONSource, Layer } from '@maplibre/maplibre-react-native';
import type { LatLon, Station } from '../data/types';
import type { Theme } from './theme';

interface Props {
  theme: Theme;
  center: LatLon;
  stations: Station[];
  cheapestIds: Set<string>;
  routes: { id: string; geometry: LatLon[] }[];
  onSelectStation?: (s: Station) => void;
}

export function PriceMap({ theme, center, stations, cheapestIds, routes, onSelectStation }: Props) {
  return (
    <Map style={StyleSheet.absoluteFill} mapStyle={theme.mapStyle} attributionPosition={{ bottom: 336, left: 8 }} logo={false}>
      <Camera initialViewState={{ center: [center.lon, center.lat], zoom: 12.2, padding: { top: 150, bottom: 320 } }} />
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
      {stations.map((s) => {
        const cheap = cheapestIds.has(s.id);
        return (
          <Marker key={s.id} lngLat={[s.lon, s.lat]} anchor="bottom" onPress={() => onSelectStation?.(s)}>
            <View
              style={[
                styles.pill,
                { backgroundColor: cheap ? theme.pillCheapBg : theme.pillBg, borderColor: cheap ? theme.pillCheapBg : theme.cardBorder },
              ]}
            >
              <Text style={[styles.price, { color: cheap ? theme.pillCheapText : theme.pillText }, cheap && styles.priceCheap]}>
                {s.price.toFixed(3).replace('.', ',')}
              </Text>
            </View>
          </Marker>
        );
      })}
    </Map>
  );
}

const styles = StyleSheet.create({
  pill: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 16,
    borderWidth: 1,
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 3,
  },
  price: { fontSize: 12.5, fontWeight: '700' },
  priceCheap: { fontSize: 14.5, fontWeight: '800' },
});
