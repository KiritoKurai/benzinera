import React, { useEffect, useRef } from 'react';
import * as maplibregl from 'maplibre-gl/dist/maplibre-gl-csp.js';
import 'maplibre-gl/dist/maplibre-gl.css';
import type { LatLon, Station } from '../data/types';
import type { Theme } from './theme';

// Worker CSP clàssic, servit com a fitxer estàtic (copiat a dist en exportar).
if (typeof window !== 'undefined') {
  (maplibregl as any).setWorkerUrl?.('/maplibre-gl-csp-worker.js');
}

interface Props {
  theme: Theme;
  center: LatLon;
  stations: Station[];
  cheapestIds: Set<string>;
  routes: { id: string; geometry: LatLon[] }[];
  onSelectStation?: (s: Station) => void;
}

export function PriceMap({ theme, center, stations, cheapestIds, routes, onSelectStation }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markersRef = useRef<maplibregl.Marker[]>([]);
  const styleRef = useRef<string>('');

  useEffect(() => {
    if (!ref.current || mapRef.current) return;
    const map = new maplibregl.Map({
      container: ref.current,
      style: theme.mapStyle,
      center: [center.lon, center.lat],
      zoom: 12.4,
      attributionControl: false,
    });
    styleRef.current = theme.mapStyle;
    map.addControl(new maplibregl.AttributionControl({ compact: true }), 'bottom-left');
    const st=document.createElement('style');
    st.textContent='.maplibregl-ctrl-attrib{font-size:9px !important;opacity:.75;margin-bottom:336px !important}';
    document.head.appendChild(st);
    mapRef.current = map;
    map.on('load', () => renderAll(map));
    return () => { map.remove(); mapRef.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    renderAll(map);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stations, cheapestIds, routes, theme, center]);

  function renderAll(map: maplibregl.Map) {
    if (styleRef.current !== theme.mapStyle) {
      styleRef.current = theme.mapStyle;
    map.addControl(new maplibregl.AttributionControl({ compact: true }), 'bottom-left');
    const st=document.createElement('style');
    st.textContent='.maplibregl-ctrl-attrib{font-size:9px !important;opacity:.75;margin-bottom:336px !important}';
    document.head.appendChild(st);
      map.setStyle(theme.mapStyle);
      map.once('style.load', () => renderAll(map));
      return;
    }
    if (!map.isStyleLoaded()) {
      map.once('style.load', () => renderAll(map));
      return;
    }
    // marcadors
    markersRef.current.forEach((m) => m.remove());
    markersRef.current = [];
    // capes de ruta: elimina les anteriors
    for (const r of routes) {
      if (map.getLayer(r.id)) map.removeLayer(r.id);
      if (map.getSource(r.id)) map.removeSource(r.id);
      if (r.geometry.length < 2) continue;
      map.addSource(r.id, {
        type: 'geojson',
        data: { type: 'Feature', geometry: { type: 'LineString', coordinates: r.geometry.map((p) => [p.lon, p.lat]) }, properties: {} },
      });
      map.addLayer({ id: r.id, type: 'line', source: r.id, paint: { 'line-color': theme.routeLine, 'line-width': 3.5, 'line-dasharray': [2, 2] } });
    }
    const you = document.createElement('div');
    you.style.cssText = `width:15px;height:15px;border-radius:50%;background:${theme.dark ? '#38bdf8' : '#e2633c'};border:3px solid #fff;box-shadow:0 0 0 7px ${theme.dark ? 'rgba(56,189,248,.25)' : 'rgba(226,99,60,.22)'}`;
    markersRef.current.push(new maplibregl.Marker({ element: you }).setLngLat([center.lon, center.lat]).addTo(map));
    for (const s of stations) {
      const cheap = cheapestIds.has(s.id);
      const el = document.createElement('div');
      el.style.cssText = `white-space:nowrap;font-family:Outfit,system-ui;font-size:${cheap ? 14.5 : 12.5}px;font-weight:${cheap ? 800 : 700};color:${cheap ? theme.pillCheapText : theme.pillText};background:${cheap ? theme.pillCheapBg : theme.pillBg};border:1px solid ${cheap ? theme.pillCheapBg : theme.cardBorder};padding:${cheap ? '6px 12px' : '4px 9px'};border-radius:16px;box-shadow:0 2px 8px rgba(0,0,0,.3)`;
      el.textContent = s.price.toFixed(3).replace('.', ',');
      markersRef.current.push(new maplibregl.Marker({ element: el, anchor: 'bottom' }).setLngLat([s.lon, s.lat]).addTo(map));
    }
    map.jumpTo({ center: [center.lon, center.lat], padding: { top: 150, bottom: 320, left: 10, right: 10 } });
  }

  return <div ref={ref} style={{ position: 'absolute', inset: 0 }} />;
}
