import { Platform } from 'react-native';

// Only the separate portal entry opts in. Expo web/customer/POS and installed
// clients retain their existing routes and bearer-session lifecycle.
let enabled = false;
export function configureDirectorBrowserMode(value: boolean) { enabled = value; }
export function isDirectorBrowserMode() { return Platform.OS === 'web' && enabled; }
