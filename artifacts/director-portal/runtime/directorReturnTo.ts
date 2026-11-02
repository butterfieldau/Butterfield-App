// Non-sensitive, memory-only destination. Never accept an external redirect.
let pending: string | null = null;
export function rememberDirectorDestination(path: string) {
  if (pending === null && /^\/director-[a-z0-9-]+(?:\?.*)?$/.test(path)) pending = path;
}
export function takeDirectorDestination(): string {
  const target = pending || '/director-dashboard';
  pending = null;
  return target;
}
