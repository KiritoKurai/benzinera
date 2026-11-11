import type { FuelProduct } from './types';

// Catàleg dels combustibles més habituals. Els IDs i camps corresponen a
// Listados/ProductosPetroliferos del Ministeri. L'app també pot carregar la
// llista completa de l'API, però el selector per defecte mostra aquests.
export const COMMON_FUELS: FuelProduct[] = [
  { id: '1', name: 'Gasolina 95 E5', short: 'G95', priceField: 'Precio Gasolina 95 E5' },
  { id: '23', name: 'Gasolina 95 E10', short: 'G95 E10', priceField: 'Precio Gasolina 95 E10' },
  { id: '3', name: 'Gasolina 98 E5', short: 'G98', priceField: 'Precio Gasolina 98 E5' },
  { id: '4', name: 'Gasoil A', short: 'Dièsel A', priceField: 'Precio Gasoleo A' },
  { id: '5', name: 'Gasoil Premium', short: 'Dièsel+', priceField: 'Precio Gasoleo Premium' },
  { id: '6', name: 'Gasoil B', short: 'Dièsel B', priceField: 'Precio Gasoleo B' },
  { id: '17', name: 'GLP', short: 'GLP', priceField: 'Precio Gases licuados del petróleo' },
  { id: '18', name: 'GNC', short: 'GNC', priceField: 'Precio Gas Natural Comprimido' },
  { id: '19', name: 'AdBlue', short: 'AdBlue', priceField: 'Precio Adblue' },
];
