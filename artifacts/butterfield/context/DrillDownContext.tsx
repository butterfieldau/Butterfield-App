import { createContext } from 'react';

/** True when a tab screen has been opened as a page on top of the tabs, so it needs a back button. */
export const DrillDownContext = createContext(false);
