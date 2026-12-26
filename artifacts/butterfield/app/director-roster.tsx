import { Redirect } from 'expo-router';

/** Preserve the legacy route while sharing the roster/timesheets workspace. */
export default function DirectorRosterScreen() {
  return <Redirect href="/director-timesheets" />;
}
