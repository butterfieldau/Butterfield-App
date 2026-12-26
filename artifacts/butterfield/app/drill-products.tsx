import React from 'react';
import ProductsScreen from './(director)/products';
import { DrillDownScreen } from '@/components/director/DrillDownScreen';

export default function DrillProductsRoute() {
  return <DrillDownScreen><ProductsScreen /></DrillDownScreen>;
}
