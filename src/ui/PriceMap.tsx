import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Dimensions, StyleSheet, Text, View } from 'react-native';
import { Map as MLMap, Camera, GeoJSONSource, Images, Layer, type CameraRef } from '@maplibre/maplibre-react-native';
import type { LatLon, Station } from '../data/types';
import type { Theme } from './theme';
import { FUEL_ICON_DARK_URI, FUEL_CHEAP_ICON_DARK_URI, FUEL_ICON_LIGHT_URI, FUEL_CHEAP_ICON_LIGHT_URI } from './fuelIcons';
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
  focus?: (LatLon & { tick: number }) | null; // centra una estació concreta (fitxa oberta)
  selectedId?: string | null; // estació de la fitxa oberta: es destaca amb un halo
  viewPadding?: { top: number; bottom: number }; // zona del mapa que queda visible (entre capçalera i full)
  followZoom?: number; // zoom en recentrar (botó ◎ o cerca)
}

/**
 * Mapa natiu. CADA estació és una icona pròpia a les seves coordenades reals:
 * cap clúster, cap recompte. Render natiu per GeoJSON (cercle + preu), que aguanta
 * centenars d'estacions sense views per marcador. Si les etiquetes de preu xoquen,
 * el motor en descarta algunes de text, però el punt de cada estació queda sempre.
 */
export function PriceMap({ theme, center, stations, cheapestIds, routes, trip, sheetMode, onSelectStation, followTick, fitRequest, focus, selectedId, viewPadding, followZoom }: Props) {
  const camRef = useRef<CameraRef>(null);
  const padRef = useRef(viewPadding);
  padRef.current = viewPadding;
  const pad = () => ({ top: (padRef.current?.top ?? 90) + 10, bottom: (padRef.current?.bottom ?? 220) + 10, left: 0, right: 0 });
  const byId = useMemo(() => new Map(stations.map((s) => [s.id, s])), [stations]);

  // La càmera segueix el centre quan canvia (cerca, recentrar); conserva el zoom de l'usuari.
  useEffect(() => {
    // API v11: { center, duration }. El padding fa que el punt quedi al MIG de la zona visible
    // (no amagat sota el full ni sota la capçalera).
    camRef.current?.easeTo?.({ center: [center.lon, center.lat], duration: 500, easing: 'ease', padding: pad() });
  }, [center.lat, center.lon]); // eslint-disable-line react-hooks/exhaustive-deps

  // Botó de recentrar / cerca: vola fins al punt i hi fa zoom.
  useEffect(() => {
    if (!followTick) return;
    camRef.current?.flyTo?.({ center: [center.lon, center.lat], zoom: followZoom ?? 15.2, duration: 900, easing: 'fly', padding: pad() });
  }, [followTick]); // eslint-disable-line react-hooks/exhaustive-deps

  // Fitxa oberta: porta l'estació a la part visible del mapa (per sobre del full inferior).
  useEffect(() => {
    if (!focus) return;
    camRef.current?.easeTo?.({
      center: [focus.lon, focus.lat],
      duration: 550,
      easing: 'ease',
      padding: pad(),
    });
  }, [focus?.tick]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!fitRequest) return;
    const h = Dimensions.get('window').height;
    camRef.current?.fitBounds?.(
      [fitRequest.sw.lon, fitRequest.sw.lat, fitRequest.ne.lon, fitRequest.ne.lat],
      {
        padding: trip
          ? { top: (padRef.current?.top ?? 90) + 40, bottom: 200, left: 36, right: 36 }
          : { ...pad(), top: pad().top + 30, bottom: pad().bottom + 30, left: 28, right: 28 },
        duration: 650,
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
        properties: { sid: s.id, name: shortName(s.rotulo || ''), price: s.price.toFixed(3).replace('.', ','), sort: s.id === selectedId ? 0 : Math.round(s.price * 1000), cheap: cheapestIds.has(s.id) ? 1 : 0, sel: s.id === selectedId ? 1 : 0 },
      })),
    }),
    [stations, cheapestIds, selectedId],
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
      {/* key per tema: en canviar clar/fosc el mapa es torna a crear sencer amb els colors nous
          (abans les capes es quedaven amb els colors del tema anterior i en mode clar no es veien) */}
      <MLMap
        key={theme.id}
        style={StyleSheet.absoluteFill}
      mapStyle={styleFailed ? (fallbackStyle as never) : theme.mapStyle}
      onDidFailLoadingMap={() => setStyleFailed(true)}
      attributionPosition={{ top: 150, right: 8 }}
      logo={false}
    >
      <Images images={theme.dark ? { bzPump: FUEL_ICON_DARK_URI, bzPumpCheap: FUEL_CHEAP_ICON_DARK_URI } : { bzPump: FUEL_ICON_LIGHT_URI, bzPumpCheap: FUEL_CHEAP_ICON_LIGHT_URI }} />
      <Camera ref={camRef} initialViewState={{ center: [center.lon, center.lat], zoom: 13, padding: pad() }} />
      <GeoJSONSource
        id="loc"
        data={{ type: 'Feature', geometry: { type: 'Point', coordinates: [center.lon, center.lat] }, properties: {} }}
      >
        <Layer
          id="locHalo"
          type="circle"
          paint={{ 'circle-radius': 18, 'circle-color': theme.dark ? '#60a5fa' : '#2563eb', 'circle-opacity': 0.18 }}
        />
        <Layer
          id="locDot"
          type="circle"
          paint={{
            'circle-radius': 7,
            'circle-color': theme.dark ? '#60a5fa' : '#2563eb',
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
          filter={['all', ['==', ['get', 'cheap'], 1], ['!=', ['get', 'sel'], 1]]}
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
          filter={['!=', ['get', 'sel'], 1]}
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
          filter={['!=', ['get', 'sel'], 1]}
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
            'text-color': ['case', ['==', ['get', 'cheap'], 1], theme.dark ? '#4ade80' : '#15803d', theme.text],
            'text-halo-color': theme.dark ? '#08121e' : '#ffffff',
            'text-halo-width': 2,
          }}
        />
        {/* Nom i preu de l'estació seleccionada: sempre visibles, a qualsevol zoom */}
        <Layer
          id="stationsSelLabel"
          type="symbol"
          filter={['==', ['get', 'sel'], 1]}
          layout={{
            'text-font': ['Noto Sans Bold'],
            'text-field': ['format', ['get', 'name'], { 'font-scale': 0.9 }, '\n', {}, ['get', 'price'], { 'font-scale': 1.15 }],
            'text-size': 13,
            'text-offset': [0, 1.9],
            'text-anchor': 'top',
            'text-line-height': 1.15,
            'text-allow-overlap': true,
            'text-ignore-placement': true,
          }}
          paint={{
            'text-color': theme.dark ? '#ffffff' : '#271e16',
            'text-halo-color': theme.dark ? '#08121e' : '#ffffff',
            'text-halo-width': 2.4,
          }}
        />
        {/* Halo de l'estació seleccionada (fitxa oberta) */}
        <Layer
          id="stationsSelHalo"
          type="circle"
          filter={['==', ['get', 'sel'], 1]}
          paint={{
            'circle-radius': 22,
            'circle-color': theme.accent,
            'circle-opacity': 0.22,
            'circle-stroke-width': 2,
            'circle-stroke-color': theme.accent,
          }}
        />
        {/* Icona de surtidor a la coordenada exacta de cada estació (asset local: també amb mapa pla offline). */}
        <Layer
          id="stationsDots"
          type="symbol"
          layout={{
            'icon-image': ['case', ['==', ['get', 'cheap'], 1], 'bzPumpCheap', 'bzPump'],
            // zoom ha d'anar a l'interpolate de primer nivell; la mida de la seleccionada va a cada parada
            'icon-size': [
              'interpolate', ['linear'], ['zoom'],
              10, ['case', ['==', ['get', 'sel'], 1], 0.5, 0.36],
              13, ['case', ['==', ['get', 'sel'], 1], 0.66, 0.5],
              16, ['case', ['==', ['get', 'sel'], 1], 0.8, 0.62],
            ],
            'icon-allow-overlap': true,
            // la icona no bloqueja els textos: així el preu i el nom no desapareixen sota el surtidor
            'icon-ignore-placement': true,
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
