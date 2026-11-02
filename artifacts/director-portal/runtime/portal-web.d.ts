import 'react-native';

// RN Web supports dataSet; native ViewProps intentionally omits browser-only
// attributes. This augmentation exists only in the disposable browser build.
declare module 'react-native' {
  interface ViewProps {
    dataSet?: Record<string, string>;
  }
}
