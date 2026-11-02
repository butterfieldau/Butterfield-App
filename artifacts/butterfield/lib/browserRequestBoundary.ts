import { isDirectorBrowserMode } from './directorBrowserMode';

export interface BrowserRequestBoundary {
  session: number;
  vault: number;
  accountId: string | null;
}

let session = 0;
let vault = 0;
let accountId: string | null = null;
let vaultToken: string | null = null;
const accessTokens = new Set<string>();

export class BrowserBoundaryError extends Error {
  readonly status = 409;
  readonly body: { code: 'SESSION_CHANGED' | 'VAULT_LOCKED' };
  constructor(vaultLocked = false) {
    super(vaultLocked
      ? 'The Vault has locked. Unlock it again before continuing.'
      : 'Your sign-in changed. Please retry from the current account.');
    this.name = 'BrowserBoundaryError';
    this.body = { code: vaultLocked ? 'VAULT_LOCKED' : 'SESSION_CHANGED' };
  }
}

export function captureBrowserBoundary(): BrowserRequestBoundary | null {
  return isDirectorBrowserMode() ? { session, vault, accountId } : null;
}

export function assertBrowserBoundary(
  boundary: BrowserRequestBoundary | null | void,
  includeVault = false,
): void {
  if (!boundary || !isDirectorBrowserMode()) return;
  if (boundary.session !== session) throw new BrowserBoundaryError();
  if (includeVault && boundary.vault !== vault) throw new BrowserBoundaryError(true);
}

export function registerBrowserCredentials(token: string, userId?: string, newSession = false) {
  if (!isDirectorBrowserMode()) return null;
  if (newSession || accountId !== (userId ?? null)) {
    session++;
    vault++;
    vaultToken = null;
    accessTokens.clear();
  }
  accountId = userId ?? null;
  accessTokens.add(token);
  // Allow the previous access token during same-family renewal, never tokens
  // from a different sign-in. These credentials exist only in this JS process.
  while (accessTokens.size > 2) accessTokens.delete(accessTokens.values().next().value!);
  return captureBrowserBoundary();
}

export function endBrowserSession() {
  if (!isDirectorBrowserMode()) return null;
  session++;
  vault++;
  accountId = null;
  vaultToken = null;
  accessTokens.clear();
  return captureBrowserBoundary();
}

export function lockBrowserVault() {
  if (!isDirectorBrowserMode()) return;
  vault++;
  vaultToken = null;
}

export function registerBrowserVaultToken(token: string) {
  if (isDirectorBrowserMode()) vaultToken = token;
}

export function assertBrowserRequestCredentials(headers: Headers) {
  if (!isDirectorBrowserMode()) return;
  const authorization = headers.get('authorization');
  if (authorization && !accessTokens.has(authorization.replace(/^Bearer\s+/i, ''))) {
    throw new BrowserBoundaryError();
  }
  const scopedToken = headers.get('x-vault-token');
  if (scopedToken && scopedToken !== vaultToken) throw new BrowserBoundaryError(true);
}
