import AsyncStorage from '@react-native-async-storage/async-storage';
import type { WidgetTaskHandlerProps } from 'react-native-android-widget';
import { fetchProvinceStations } from '../data/ministerio';
import { COMMON_FUELS } from '../data/fuelCatalog';
import { buildSnapshot, readSnapshot, SNAP_KEY, type WidgetSnapshot } from './snapshot';
import { renderPumpWidget } from './PumpWidget';

const STALE_MS = 25 * 60 * 1000;

/** Baixa preus nous per al widget (sense obrir l'app). Si falla, es queda amb l'últim resum. */
async function refreshSnapshot(snap: WidgetSnapshot): Promise<WidgetSnapshot> {
  const fuel = COMMON_FUELS.find((f) => f.id === snap.fuelId);
  if (!fuel || !snap.provinces.length) return snap;
  try {
    const sets = await Promise.all(snap.provinces.map((p) => fetchProvinceStations(p, fuel)));
    const stations = sets.flatMap((d) => d.stations).filter((s) => !s.restricted);
    const next = buildSnapshot({
      stations,
      loc: snap.loc,
      fuelId: snap.fuelId,
      fuelShort: snap.fuelShort,
      provinces: snap.provinces,
      favorites: snap.favorites,
      radiusKm: snap.radiusKm,
      updatedAt: Date.now(),
    });
    await AsyncStorage.setItem(SNAP_KEY, JSON.stringify(next));
    return next;
  } catch {
    return snap;
  }
}

export async function widgetTaskHandler(props: WidgetTaskHandlerProps) {
  switch (props.widgetAction) {
    case 'WIDGET_ADDED':
    case 'WIDGET_UPDATE':
    case 'WIDGET_RESIZED': {
      let snap = await readSnapshot();
      // pinta de seguida el que hi ha i, si és vell, baixa preus i torna a pintar
      props.renderWidget(renderPumpWidget(snap, props.widgetInfo));
      if (snap && Date.now() - snap.updatedAt > STALE_MS) {
        snap = await refreshSnapshot(snap);
        props.renderWidget(renderPumpWidget(snap, props.widgetInfo));
      }
      break;
    }
    default:
      break;
  }
}
