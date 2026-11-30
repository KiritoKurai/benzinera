import { registerRootComponent } from 'expo';

import App from './App';
import { defineAlertTask } from './src/data/alerts';

// La tasca en segon pla s'ha de definir a l'arrencada, fora de qualsevol component.
defineAlertTask();

// registerRootComponent calls AppRegistry.registerComponent('main', () => App);
// It also ensures that whether you load the app in Expo Go or in a native build,
// the environment is set up appropriately
registerRootComponent(App);
