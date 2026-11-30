declare module '*.css';
declare module 'maplibre-gl/dist/maplibre-gl-csp.js' {
  export * from 'maplibre-gl';
}
declare module '*.png' {
  const src: string;
  export default src;
}
