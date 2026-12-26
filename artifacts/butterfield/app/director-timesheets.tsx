import React from 'react';
import DirectorTimesheetsScreen from './(director)/timesheets';
import { TimesheetsAccess } from '@/components/director/TimesheetsAccess';

// Timesheets as a stack screen, so it slides in and swipes back like other pages.
export default function DirectorTimesheetsRoute() {
  return <TimesheetsAccess><DirectorTimesheetsScreen /></TimesheetsAccess>;
}
