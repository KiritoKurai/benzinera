import { titleCase } from './components';
import React, { useEffect, useRef, useState } from 'react';
import maplibregl from 'maplibre-gl';
import type { LatLon, Station } from '../data/types';
// Icones de surtidor (data URI locals: funcionen també amb el mapa pla offline, sense dependre de glifos remots)
import { FUEL_ICON_DARK_URI, FUEL_CHEAP_ICON_DARK_URI, FUEL_ICON_LIGHT_URI, FUEL_CHEAP_ICON_LIGHT_URI } from './fuelIcons';
import type { Theme } from './theme';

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
  onViewChange?: (center: LatLon, zoom: number) => void;
  followTick?: number;
  fitRequest?: MapFitRequest | null;
  focus?: (LatLon & { tick: number }) | null;
  selectedId?: string | null;
  viewPadding?: { top: number; bottom: number };
  followZoom?: number;
}

/**
 * Versió web (mateixes decisions que la nativa): cada estació és un punt propi a
 * les seves coordenades via GeoJSON source + layers (cercle sempre visible; text
 * de preu amb col·lisió gestionada pel motor). Cap clúster ni recompte.
 */
export function PriceMap({ theme, center, stations, cheapestIds, routes, trip, sheetMode, onSelectStation, onViewChange, followTick, fitRequest, focus, viewPadding, followZoom }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const styleRef = useRef<string>('');
  const youRef = useRef<maplibregl.Marker | null>(null);
  const lastCenter = useRef<string>('');
  const lastTick = useRef<number>(-1);
  const lastFit = useRef<number>(-1);
  const onViewChangeRef = useRef(onViewChange);
  const onSelectRef = useRef(onSelectStation);
  const byIdRef = useRef(new Map<string, Station>());
  const lastDataSig = useRef<string>('');
  const renderQueued = useRef(false);
  const [styleFallback, setStyleFallback] = useState(false);
  const iconsReady = useRef(false);
  // Sempre l'última versió de renderAll (les crides diferides no han d'usar dades antigues)
  const renderRef = useRef<(m: maplibregl.Map) => void>(() => {});
  onViewChangeRef.current = onViewChange;
  renderRef.current = (m) => renderAll(m);
  onSelectRef.current = onSelectStation;
  byIdRef.current = new Map(stations.map((s) => [s.id, s]));

  useEffect(() => {
    if (!ref.current || mapRef.current) return;
    const map = new maplibregl.Map({
      container: ref.current,
      style: (theme.mapStyle.startsWith('{') ? JSON.parse(theme.mapStyle) : theme.mapStyle) as never,
      center: [center.lon, center.lat],
      zoom: 12.4,
      attributionControl: false,
    });
    styleRef.current = theme.mapStyle;
    (window as any).__bzMap = map;
    map.addControl(new maplibregl.AttributionControl({ compact: true }), 'top-right');
    // Sense connexió l'estil remot no carrega: cau a un fons pla perquè les estacions segueixin visibles
    map.on('error', () => {
      if (!map.isStyleLoaded()) {
        setStyleFallback((cur: boolean) => {
          if (!cur) map.setStyle({ version: 8, sources: {}, layers: [{ id: 'bg', type: 'background', paint: { 'background-color': theme.bg } }] } as any);
          return true;
        });
      }
    });
    const st = document.createElement('style');
    st.textContent = '.maplibregl-ctrl-attrib{font-size:9px !important;opacity:.75;margin-top:150px !important}';
    document.head.appendChild(st);
    mapRef.current = map;
    // Icones de les estacions: un cop carregades, es pinten
    const ensureIcons = () => {
      const jobs: Promise<void>[] = [];
      for (const [name, url] of [['bzPump', theme.dark ? FUEL_ICON_DARK_URI : FUEL_ICON_LIGHT_URI], ['bzPumpCheap', theme.dark ? FUEL_CHEAP_ICON_DARK_URI : FUEL_CHEAP_ICON_LIGHT_URI]] as const) {
        if (map.hasImage(name)) continue;
        jobs.push(
          map
            .loadImage(url)
            .then((res) => {
              if (!map.hasImage(name)) map.addImage(name, res.data, { pixelRatio: 2 });
            })
            .catch(() => {}),
        );
      }
      void Promise.all(jobs).then(() => {
        iconsReady.current = true;
        renderRef.current(map);
      });
    };
    ensureIcons();
    // hook de diagnòstic només per a l'entorn de proves local
    if (typeof window !== 'undefined' && (location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
      (window as any).__mlmap = map;
    }
    map.once('idle', () => {
      map.setPadding(paddingFor(map, trip, sheetMode));
      renderRef.current(map);
      const c = map.getCenter();
      onViewChangeRef.current?.({ lat: c.lat, lon: c.lng }, map.getZoom());
    });
    map.on('moveend', () => {
      const c = map.getCenter();
      onViewChangeRef.current?.({ lat: c.lat, lon: c.lng }, map.getZoom());
    });
    return () => { map.remove(); mapRef.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (styleRef.current !== theme.mapStyle) {
      styleRef.current = theme.mapStyle;
      (map as any).__stationsBound = false;
      map.setStyle((theme.mapStyle.startsWith('{') ? JSON.parse(theme.mapStyle) : theme.mapStyle) as never);
      map.once('styledata', () => renderRef.current(map));
      return;
    }
    renderAll(map);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stations, cheapestIds, routes, trip, sheetMode, theme, center, followTick, fitRequest]);

  function paddingFor(map: maplibregl.Map, t: typeof trip, mode: typeof sheetMode) {
    const h = map.getContainer().clientHeight || 700;
    return { top: 150, right: 24, left: 24, bottom: t ? 170 : mode === 'collapsed' ? 100 : Math.round(h * 0.62) };
  }

  function renderAll(map: maplibregl.Map) {
    if (!map || !map.isStyleLoaded()) {
      if (map && !renderQueued.current) { renderQueued.current = true; map.once('idle', () => { renderQueued.current = false; renderRef.current(map); }); }
      return;
    }
    // Font de la posició de l'usuari (punt DOM, com abans)
    youRef.current?.remove();
    const you = document.createElement('div');
    you.style.cssText = `width:15px;height:15px;border-radius:50%;background:${theme.dark ? '#38bdf8' : '#e2633c'};border:3px solid #fff;box-shadow:0 0 0 7px ${theme.dark ? 'rgba(56,189,248,.25)' : 'rgba(226,99,60,.22)'}`;
    youRef.current = new maplibregl.Marker({ element: you }).setLngLat([center.lon, center.lat]).addTo(map);

    // Rutes guardades
    for (const r of routes) {
      if (map.getLayer(r.id)) map.removeLayer(r.id);
      if (map.getSource(r.id)) map.removeSource(r.id);
      if (r.geometry.length < 2) continue;
      map.addSource(r.id, {
        type: 'geojson',
        data: { type: 'Feature', geometry: { type: 'LineString', coordinates: r.geometry.map((p) => [p.lon, p.lat]) }, properties: {} },
      });
      map.addLayer({ id: r.id, type: 'line', source: r.id, paint: { 'line-color': theme.routeLine, 'line-width': 3.5, 'line-dasharray': [2, 2] } }, map.getLayer('stationsNamesCheap') ? 'stationsNamesCheap' : undefined);
    }
    // Trajecte actiu
    if (map.getLayer('tripEndDot')) map.removeLayer('tripEndDot');
    if (map.getSource('tripEnd')) map.removeSource('tripEnd');
    if (map.getLayer('trip-line')) map.removeLayer('trip-line');
    if (map.getSource('trip')) map.removeSource('trip');
    if (trip && trip.geometry.length > 1) {
      map.addSource('trip', {
        type: 'geojson',
        data: { type: 'Feature', geometry: { type: 'LineString', coordinates: trip.geometry.map((q) => [q.lon, q.lat]) }, properties: {} },
      });
      map.addLayer({ id: 'trip-line', type: 'line', source: 'trip', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': theme.accent, 'line-width': 5, 'line-opacity': 0.9 } }, map.getLayer('stationsNamesCheap') ? 'stationsNamesCheap' : undefined);
      const e = trip.geometry[trip.geometry.length - 1];
      map.addSource('tripEnd', { type: 'geojson', data: { type: 'Feature', geometry: { type: 'Point', coordinates: [e.lon, e.lat] }, properties: {} } });
      map.addLayer({ id: 'tripEndDot', type: 'circle', source: 'tripEnd', paint: { 'circle-radius': 7, 'circle-color': '#ffffff', 'circle-stroke-color': theme.accent, 'circle-stroke-width': 4 } }, map.getLayer('stationsNamesCheap') ? 'stationsNamesCheap' : undefined);
    }
    // Estacions: una sola font GeoJSON; cada estació = 1 punt a la seva coordenada
    const fc = {
      type: 'FeatureCollection' as const,
      features: stations.map((s) => ({
        type: 'Feature' as const,
        id: s.id,
        geometry: { type: 'Point' as const, coordinates: [s.lon, s.lat] },
        properties: { sid: s.id, name: ((n) => (n.length > 16 ? n.slice(0, 15) + '…' : n))(titleCase(s.rotulo || '')), sort: Math.round(s.price * 1000), price: s.price.toFixed(3).replace('.', ','), cheap: cheapestIds.has(s.id) ? 1 : 0 },
      })),
    };
    // La font es crea buida una sola vegada; setData NOMÉS si les dades han canviat
    // (setData repetits en ràfega durant la càrrega deixaven les tiles del worker en error).
    let h = cheapestIds.size;
    for (const st of stations) { for (const ch of st.id + st.price.toFixed(3)) h = (h * 33 + ch.charCodeAt(0)) | 0; }
    const sig = String(h);
    const existing = map.getSource('stations') as maplibregl.GeoJSONSource | undefined;
    if (existing) {
      if (sig !== lastDataSig.current) { lastDataSig.current = sig; existing.setData(fc as any); }
    } else if (iconsReady.current || map.hasImage('bzPump')) {
      map.addSource('stations', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } as any });
      lastDataSig.current = sig;
      (map.getSource('stations') as maplibregl.GeoJSONSource).setData(fc as any);
      map.addLayer({
        id: 'stationsNamesCheap',
        type: 'symbol',
        source: 'stations',
        minzoom: 12,
        maxzoom: 13,
        filter: ['==', ['get', 'cheap'], 1],
        layout: {
          'text-font': ['Noto Sans Bold'],
          'text-field': ['get', 'name'],
          'text-size': ['interpolate', ['linear'], ['zoom'], 12, 9.5, 14, 11, 17, 12.5],
          'symbol-sort-key': ['get', 'sort'],
          'text-max-width': 8,
          'text-offset': [0, -1.6],
          'text-anchor': 'bottom',
          'text-allow-overlap': false,
          'text-padding': 5,
          'text-optional': true,
        },
        paint: { 'text-color': theme.dark ? '#b8c7d9' : '#475569', 'text-halo-color': theme.dark ? '#08121e' : '#ffffff', 'text-halo-width': 2 },
      });
      map.addLayer({
        id: 'stationsNames',
        type: 'symbol',
        source: 'stations',
        minzoom: 13,
        layout: {
          'text-font': ['Noto Sans Bold'],
          'text-field': ['get', 'name'],
          'text-size': ['interpolate', ['linear'], ['zoom'], 12, 9.5, 14, 11, 17, 12.5],
          'symbol-sort-key': ['get', 'sort'],
          'text-max-width': 8,
          'text-offset': [0, -1.6],
          'text-anchor': 'bottom',
          'text-allow-overlap': false,
          'text-padding': 5,
          'text-optional': true,
        },
        paint: { 'text-color': theme.dark ? '#b8c7d9' : '#475569', 'text-halo-color': theme.dark ? '#08121e' : '#ffffff', 'text-halo-width': 2 },
      });
      map.addLayer({
        id: 'stationsPrices',
        type: 'symbol',
        source: 'stations',
        layout: {
          'text-font': ['Noto Sans Bold'],
          'text-field': ['get', 'price'],
          'text-size': ['interpolate', ['linear'], ['zoom'], 11, 10, 14, 12, 17, 13.5],
          'symbol-sort-key': ['get', 'sort'],
          'text-max-width': 9,
          'text-offset': [0, 1.5],
          'text-anchor': 'top',
          'text-allow-overlap': false,
          'text-padding': 5,
          'text-optional': true,
        },
        paint: {
          'text-color': ['case', ['==', ['get', 'cheap'], 1], theme.dark ? '#4ade80' : '#15803d', theme.text],
          'text-halo-color': theme.dark ? '#08121e' : '#ffffff',
          'text-halo-width': 2,
        },
      });
      map.addLayer({
        id: 'stationsDots',
        type: 'symbol',
        source: 'stations',
        layout: {
          'icon-image': ['case', ['==', ['get', 'cheap'], 1], 'bzPumpCheap', 'bzPump'],
          'icon-size': ['interpolate', ['linear'], ['zoom'], 10, 0.36, 13, 0.5, 16, 0.62],
          'icon-allow-overlap': true,
          // la icona no bloqueja els textos: així el preu i el nom no desapareixen sota el surtidor
            'icon-ignore-placement': true,
        },
      });
    }
    if (!(map as any).__stationsBound) {
      (map as any).__stationsBound = true;
      map.on('click', 'stationsDots', (e) => {
        const f = e.features?.[0];
        const sid = (f?.properties as any)?.sid;
        const st2 = sid ? byIdRef.current.get(String(sid)) : null;
        if (st2) onSelectRef.current?.(st2);
      });
      map.on('mouseenter', 'stationsDots', () => { map.getCanvas().style.cursor = 'pointer'; });
      map.on('mouseleave', 'stationsDots', () => { map.getCanvas().style.cursor = ''; });
    }
    // Colors del tema si canvien (tema clar/fosc): repinta
    map.setPaintProperty('stationsPrices', 'text-color', ['case', ['==', ['get', 'cheap'], 1], theme.dark ? '#4ade80' : '#15803d', theme.text]);
    map.setPaintProperty('stationsPrices', 'text-halo-color', theme.dark ? '#08121e' : '#ffffff');

    // Ajust de límits (trajecte): prioritari sobre el recentrat simple.
    const ft = fitRequest?.tick ?? -1;
    if (fitRequest && ft !== lastFit.current) {
      lastFit.current = ft;
      lastCenter.current = `${center.lat.toFixed(4)},${center.lon.toFixed(4)}`;
      map.fitBounds([[fitRequest.sw.lon, fitRequest.sw.lat], [fitRequest.ne.lon, fitRequest.ne.lat]], { duration: 600, padding: { top: 190, bottom: 230, left: 36, right: 36 }, maxZoom: 16 });
      return;
    }
    const key = `${center.lat.toFixed(4)},${center.lon.toFixed(4)}`;
    const tick = followTick ?? -1;
    if (key !== lastCenter.current || tick !== lastTick.current) {
      const zoomIn = tick !== lastTick.current && lastTick.current !== -1;
      lastCenter.current = key;
      lastTick.current = tick;
      const padding = { top: (viewPadding?.top ?? 90) + 10, bottom: (viewPadding?.bottom ?? 220) + 10, left: 0, right: 0 };
      if (zoomIn) map.flyTo({ center: [center.lon, center.lat], zoom: followZoom ?? 15.2, duration: 900, padding });
      else map.easeTo({ center: [center.lon, center.lat], duration: 400, padding });
    }
  }

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !focus) return;
    map.easeTo({ center: [focus.lon, focus.lat], duration: 550, padding: { top: (viewPadding?.top ?? 90) + 10, bottom: (viewPadding?.bottom ?? 220) + 10, left: 0, right: 0 } });
  }, [focus?.tick]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div style={{ position: 'absolute', inset: 0 }}>
      <div ref={ref} style={{ position: 'absolute', inset: 0 }} />
      {styleFallback && (
        <div
          style={{
            position: 'absolute',
            top: '38%',
            left: '50%',
            transform: 'translateX(-50%)',
            background: theme.pillBg,
            color: theme.warn,
            border: `1px solid ${theme.warn}`,
            borderRadius: 999,
            padding: '4px 12px',
            fontSize: 11,
            fontWeight: 700,
            pointerEvents: 'none',
            whiteSpace: 'nowrap',
          }}
        >
          Mapa no disponible sense connexió
        </div>
      )}
    </div>
  );
}
