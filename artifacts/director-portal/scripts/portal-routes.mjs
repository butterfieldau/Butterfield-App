import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const aliases = {
  'director-dashboard': 'index', 'director-orders': 'orders', 'director-users': 'users',
  'director-products': 'products', 'director-customers': 'customers', 'director-profile': 'profile',
  'director-schedule': 'schedule', 'director-timesheets': 'timesheets',
  'director-more': 'more', 'director-tasks': 'tasks', 'director-stores': 'stores',
};
export const sharedPages = ['notification-prefs.tsx', 'edit-details.tsx', 'notifications.tsx'];

// Published static routing must have exact entries for every browser page.
// Client-side navigation alone cannot verify hard refreshes at those URLs.
export async function getPortalPaths() {
  const source = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../butterfield/app');
  const files = await fs.readdir(source, { withFileTypes: true });
  const screens = files.filter(file => file.isFile() && /^director-[a-z0-9-]+\.tsx$/.test(file.name))
    .map(file => file.name.replace(/\.tsx$/, ''));
  return [...new Set([
    'director', ...Object.keys(aliases), 'director-settings-directors',
    ...sharedPages.map(file => file.replace(/\.tsx$/, '')), ...screens,
  ])].sort().map(screen => '/' + screen);
}
