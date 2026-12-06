export interface FuelProduct {
  id: string; // IDProducto del Ministeri
  name: string; // "Gasolina 95 E5"
  short: string; // "G95E5"
  priceField: string; // camp al dump: "Precio Gasolina 95 E5"
}

export interface Station {
  id: string; // IDEESS
  rotulo: string;
  address: string;
  municipio: string;
  provincia: string;
  idMunicipio: string;
  lat: number;
  lon: number;
  horario: string;
  price: number; // preu del combustible seleccionat, €/l
  restricted?: boolean; // «Tipo Venta» R: venda restringida (cooperatives, socis, professionals)
}

export interface LatLon {
  lat: number;
  lon: number;
}

export interface SavedRoute {
  id: string;
  name: string; // "Casa → Feina"
  origin: LatLon & { label: string };
  dest: LatLon & { label: string };
  geometry: LatLon[]; // polilínia OSRM (buida fins al primer càlcul)
}

export interface RouteMatch {
  routeId: string;
  station: Station;
  detourKm: number; // distància aproximada al corredor de la ruta
  priceVsHomeAvg: number; // negatiu = més barata que la mitjana del voltant
}
