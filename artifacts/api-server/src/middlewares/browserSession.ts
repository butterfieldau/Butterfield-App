import type { RequestHandler } from 'express';

const COOKIE = '__Secure-butterfield_director';
const cookieOptions = {
  httpOnly: true,
  secure: true,
  sameSite: 'strict' as const,
  path: '/api/auth/browser',
};

/**
 * Browser transport adapter. The underlying native handlers still own password
 * checks, rotation, recovery, family locking and revocation. Cookies are never
 * accepted by normal bearer-authenticated management endpoints.
 */
export const browserSessionTransport: RequestHandler = (req, res, next) => {
  if (!req.path.startsWith('/browser/')) return next();
  const action = req.path.slice('/browser'.length);
  if (req.method !== 'POST' || !['/staff-login', '/refresh', '/logout'].includes(action)) {
    res.status(404).json({ error: 'Unknown browser session action.' });
    return;
  }
  const origin = req.get('origin');
  const host = req.get('x-forwarded-host')?.split(',')[0]?.trim() || req.get('host');
  let sameOrigin = false;
  try {
    const parsed = new URL(origin || '');
    sameOrigin = parsed.protocol === 'https:' && parsed.host === host;
  } catch { /* Missing and opaque origins fail closed. */ }
  if (!sameOrigin || req.get('X-Browser-Session') !== '1' || req.get('sec-fetch-site') === 'cross-site') {
    res.status(403).json({ error: 'Browser session requests must come from this site.', code: 'ORIGIN_REJECTED' });
    return;
  }
  res.setHeader('Cache-Control', 'no-store');
  req.headers['x-session-renewal'] = '1';
  // Never accept a JS-supplied refresh token on the cookie transport.
  req.body = action === '/staff-login'
    ? { email: req.body?.email, password: req.body?.password }
    : { refreshToken: req.cookies?.[COOKIE] };
  if (action === '/refresh' && !req.body.refreshToken) {
    res.status(401).json({ error: 'Please sign in to the Director portal.', code: 'SESSION_INVALID' });
    return;
  }
  req.url = action;
  res.locals.browserSession = true;
  const json = res.json.bind(res);
  res.json = ((body: any) => {
    if (body?.refreshToken && res.statusCode < 400) {
      res.cookie(COOKIE, body.refreshToken, {
        ...cookieOptions,
        maxAge: 30 * 24 * 60 * 60 * 1000,
      });
      const { refreshToken: _secret, ...safeBody } = body;
      return json(safeBody);
    }
    if (action === '/logout' || [401, 403].includes(res.statusCode)) {
      res.clearCookie(COOKIE, cookieOptions);
    }
    return json(body);
  }) as typeof res.json;
  next();
};
