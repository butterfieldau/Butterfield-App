import React from 'react';
import OrdersScreen from './(director)/orders';
import { DrillDownScreen } from '@/components/director/DrillDownScreen';

export default function DrillOrdersRoute() {
  return <DrillDownScreen><OrdersScreen /></DrillDownScreen>;
}
