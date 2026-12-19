import React from 'react';
import { Redirect } from 'expo-router';

export default function DirectorWholesaleAccountsRedirect() {
  return <Redirect href={'/(director)/users?tab=Wholesale' as any} />;
}
