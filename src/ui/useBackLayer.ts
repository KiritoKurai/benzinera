import { useEffect, useRef } from 'react';
import { BackHandler } from 'react-native';

/**
 * Capa del botó/gest «enrere» d'Android. Mentre `active` és cert, enrere crida `onBack`
 * en lloc de sortir de l'app. React Native crida primer l'últim subscriptor, així que
 * la capa oberta més recentment (fitxa, trajecte…) es tanca abans que la de sota (pestanya).
 */
export function useBackLayer(active: boolean, onBack: () => void) {
  const cb = useRef(onBack);
  cb.current = onBack;
  useEffect(() => {
    if (!active) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      cb.current();
      return true;
    });
    return () => sub.remove();
  }, [active]);
}
