import React from 'react';
import PeopleScreen from './(director)/users';
import { DrillDownScreen } from '@/components/director/DrillDownScreen';

export default function DrillPeopleRoute() {
  return <DrillDownScreen><PeopleScreen /></DrillDownScreen>;
}
