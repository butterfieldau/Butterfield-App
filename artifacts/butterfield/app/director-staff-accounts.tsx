import React from 'react';
import { Redirect } from 'expo-router';

export default function DirectorStaffAccountsRedirect() {
  return <Redirect href={'/(director)/users?tab=Staff' as any} />;
}
