import { randomToken, sign, unsign } from '../crypto';
import { createHash } from 'node:crypto';

const AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
export const OAUTH_COOKIE = 'wk_oauth';

export type OAuthState = { nonce: string; verifier: string; returnTo: string; exp: number };
export type GoogleProfile = { sub: string; email: string; name: string; picture: string | null };
type Config = { clientId: string; clientSecret: string; redirectUri: string; secret: string };

/** Only same-site relative paths: "/x", never "//host" or "/\\host". */
export function safeReturnTo(value: unknown) {
  const v = typeof value === 'string' ? value : '';
  return /^\/(?![/\\])[\w\-./?=&%#]*$/.test(v) && v.length <= 200 ? v : '/start/save';
}

/** Builds the Google authorization URL and the signed, short-lived state cookie value (PKCE verifier inside). */
export function authorization(cfg: Config, returnTo: string) {
  const state: OAuthState = { nonce: randomToken(16), verifier: randomToken(48), returnTo: safeReturnTo(returnTo), exp: Date.now() + 10 * 60_000 };
  const challenge = createHash('sha256').update(state.verifier).digest('base64url');
  const url = new URL(AUTH_URL);
  url.search = new URLSearchParams({
    client_id: cfg.clientId, redirect_uri: cfg.redirectUri, response_type: 'code', scope: 'openid email profile',
    state: state.nonce, code_challenge: challenge, code_challenge_method: 'S256', prompt: 'select_account',
  }).toString();
  return { url: url.toString(), cookie: sign(state, cfg.secret) };
}

export function readState(cookie: string | undefined, nonce: unknown, secret: string): OAuthState | undefined {
  const state = unsign<OAuthState>(cookie, secret);
  if (!state || typeof nonce !== 'string' || state.nonce !== nonce || state.exp < Date.now()) return undefined;
  return state;
}

/**
 * Exchanges the code for tokens and reads the ID token. The token comes straight from Google over TLS in response to
 * our authenticated request, so its claims are trusted per OpenID Connect Core 3.1.3.7; we still check aud, iss, exp and email_verified.
 */
export async function exchange(cfg: Config, code: string, verifier: string, fetcher: typeof fetch = fetch): Promise<GoogleProfile> {
  const response = await fetcher(TOKEN_URL, {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ code, client_id: cfg.clientId, client_secret: cfg.clientSecret, redirect_uri: cfg.redirectUri, grant_type: 'authorization_code', code_verifier: verifier }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error('token exchange failed: ' + response.status);
  const body = await response.json() as { id_token?: string };
  const payload = body.id_token?.split('.')[1];
  if (!payload) throw new Error('no id token');
  const claims = JSON.parse(Buffer.from(payload, 'base64url').toString()) as Record<string, unknown>;
  if (claims.aud !== cfg.clientId) throw new Error('wrong audience');
  if (claims.iss !== 'https://accounts.google.com' && claims.iss !== 'accounts.google.com') throw new Error('wrong issuer');
  if (typeof claims.exp !== 'number' || claims.exp * 1000 < Date.now()) throw new Error('expired');
  if (claims.email_verified !== true || typeof claims.email !== 'string' || typeof claims.sub !== 'string') throw new Error('unverified email');
  return { sub: claims.sub, email: claims.email, name: typeof claims.name === 'string' ? claims.name : '', picture: typeof claims.picture === 'string' ? claims.picture : null };
}
