import { registerRootComponent } from 'expo';
import { Platform } from 'react-native';

import App from './App';
import { defineAlertTask } from './src/data/alerts';

// La tasca en segon pla s'ha de definir a l'arrencada, fora de qualsevol component.
defineAlertTask();

// Widget de la pantalla d'inici (Android): el dibuixa una tasca JS sense obrir l'app.
if (Platform.OS === 'android') {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { registerWidgetTaskHandler } = require('react-native-android-widget') as typeof import('react-native-android-widget');
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { widgetTaskHandler } = require('./src/widget/taskHandler') as typeof import('./src/widget/taskHandler');
  registerWidgetTaskHandler(widgetTaskHandler);
}

// registerRootComponent calls AppRegistry.registerComponent('main', () => App);
// It also ensures that whether you load the app in Expo Go or in a native build,
// the environment is set up appropriately
registerRootComponent(App);
