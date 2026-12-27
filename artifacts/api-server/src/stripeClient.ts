import Stripe from 'stripe';
import { StripeSync } from 'stripe-replit-sync';

// Keep the API version aligned with the mobile Stripe SDK; Stripe's generated
// type only accepts the newest version published with the installed SDK.
export const STRIPE_API_VERSION = '2026-04-22.dahlia' as Stripe.LatestApiVersion;

async function fetchCredentialsForEnv(
  hostname: string,
  xReplitToken: string,
  environment: string,
): Promise<{ publishableKey: string; secretKey: string } | null> {
  const url = new URL(`https://${hostname}/api/v2/connection`);
  url.searchParams.set('include_secrets', 'true');
  url.searchParams.set('connector_names', 'stripe');
  url.searchParams.set('environment', environment);

  const resp = await fetch(url.toString(), {
    headers: {
      'Accept': 'application/json',
      'X-Replit-Token': xReplitToken,
    },
    signal: AbortSignal.timeout(10_000),
  });

  if (!resp.ok) return null;

  const data = await resp.json() as any;
  const settings = data.items?.[0]?.settings;

  if (!settings?.secret || !settings?.publishable) return null;

  return {
    publishableKey: settings.publishable,
    secretKey: settings.secret,
  };
}

async function getCredentials(): Promise<{ publishableKey: string; secretKey: string }> {
  const hostname = process.env.REPLIT_CONNECTORS_HOSTNAME;
  const xReplitToken = process.env.REPL_IDENTITY
    ? 'repl ' + process.env.REPL_IDENTITY
    : process.env.WEB_REPL_RENEWAL
      ? 'depl ' + process.env.WEB_REPL_RENEWAL
      : null;

  if (!hostname || !xReplitToken) {
    throw new Error('Stripe integration not available: missing Replit connector environment variables.');
  }

  const isProduction = process.env.REPLIT_DEPLOYMENT === '1';

  // Try the target environment first, then fall back to the other.
  // This handles the common case where the integration was set up in
  // development but the deployed app needs it too.
  const primary   = isProduction ? 'production' : 'development';
  const fallback  = isProduction ? 'development' : 'production';

  const creds =
    (await fetchCredentialsForEnv(hostname, xReplitToken, primary)) ??
    (await fetchCredentialsForEnv(hostname, xReplitToken, fallback));

  if (!creds) {
    throw new Error(
      'Stripe integration not connected or missing keys. ' +
      'Connect Stripe via the Integrations tab first.'
    );
  }

  return creds;
}

// WARNING: Never cache this client — tokens expire.
export async function getUncachableStripeClient(): Promise<Stripe> {
  const { secretKey } = await getCredentials();
  return new Stripe(secretKey, { apiVersion: STRIPE_API_VERSION });
}

export async function getStripePublishableKey(): Promise<string | null> {
  try {
    const { publishableKey } = await getCredentials();
    return publishableKey;
  } catch {
    return null;
  }
}

export async function getStripeSync(): Promise<StripeSync> {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) throw new Error('DATABASE_URL environment variable is required');
  const { secretKey } = await getCredentials();
  return new StripeSync({
    poolConfig: { connectionString: databaseUrl, max: 2 },
    stripeSecretKey: secretKey,
  });
}
