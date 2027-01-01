// Hevy OAuth, as documented at developers.hevy.com/authentication.
// Holds no database: tokens live in an encrypted, HttpOnly cookie in the user's own browser.
// Workout data never passes through here. The page calls api.hevyapp.com directly.
import { createCipheriv, createDecipheriv, createHash, randomBytes, timingSafeEqual } from 'node:crypto';

const AUTHORIZE = 'https://hevy.com/oauth/authorize';
const TOKEN = 'https://hevy.com/api/token';
const SESSION = '__Host-core';
const STATE = '__Host-core-state';
const SESSION_AGE = 60 * 60 * 24 * 30;
const EARLY = 5 * 60_000; // refresh when under five minutes are left

const config = (env) => {
  const id = env.HEVY_CLIENT_ID;
  const secret = env.HEVY_CLIENT_SECRET;
  const key = env.SESSION_SECRET;
  const origin = env.APP_ORIGIN?.replace(/\/$/, '');
  return id && secret && key && key.length >= 32 && origin ? { id, secret, key, origin } : null;
};

const keyOf = (secret) => createHash('sha256').update(secret).digest();
export function seal(value, secret) {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', keyOf(secret), iv);
  const body = Buffer.concat([c.update(JSON.stringify(value), 'utf8'), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), body]).toString('base64url');
}
export function open(text, secret) {
  try {
    const b = Buffer.from(text, 'base64url');
    const d = createDecipheriv('aes-256-gcm', keyOf(secret), b.subarray(0, 12));
    d.setAuthTag(b.subarray(12, 28));
    return JSON.parse(Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8'));
  } catch {
    return null; // tampered with, or sealed under an older secret
  }
}

const cookie = (name, value, age) => `${name}=${value}; Path=/; Max-Age=${age}; HttpOnly; Secure; SameSite=Lax`;
const readCookie = (req, name) =>
  (req.headers.get('cookie') ?? '')
    .split(/;\s*/)
    .find((c) => c.startsWith(name + '='))
    ?.slice(name.length + 1);

const json = (status, body, cookies = []) => {
  const h = new Headers({ 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  for (const c of cookies) h.append('Set-Cookie', c);
  return new Response(JSON.stringify(body), { status, headers: h });
};
const redirect = (to, cookies = []) => {
  const h = new Headers({ Location: to, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' });
  for (const c of cookies) h.append('Set-Cookie', c);
  return new Response(null, { status: 302, headers: h });
};

const same = (a, b) => {
  const x = Buffer.from(String(a ?? ''));
  const y = Buffer.from(String(b ?? ''));
  return x.length > 0 && x.length === y.length && timingSafeEqual(x, y);
};

/** 'refused' means Hevy said no. 'down' means we do not know, so the session must be kept. */
async function askHevy(params, cfg, fetcher) {
  let res;
  try {
    res = await fetcher(TOKEN, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
      body: new URLSearchParams({ ...params, client_id: cfg.id, client_secret: cfg.secret }),
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    return 'down';
  }
  if (res.status === 400 || res.status === 401 || res.status === 403) return 'refused';
  if (!res.ok) return 'down';
  const t = await res.json().catch(() => null);
  return t?.access_token && t?.refresh_token ? t : 'down';
}

const toSession = (t, before = {}) => ({
  a: t.access_token,
  r: t.refresh_token,
  x: Date.now() + (Number(t.expires_in) || 3600) * 1000,
  u: t.username ?? before.u ?? null,
});

export async function handleAuth(req, env = process.env, fetcher = fetch) {
  const url = new URL(req.url);
  const action = url.pathname.split('/').pop();
  const cfg = config(env);

  if (action === 'status' && req.method === 'GET') return json(200, { ready: cfg !== null });
  if (!cfg) return action === 'token' ? json(401, { code: 'not-configured' }) : json(503, { code: 'not-configured' });

  if (action === 'login' && req.method === 'GET') {
    const state = randomBytes(24).toString('base64url');
    const to = new URL(AUTHORIZE);
    to.searchParams.set('client_id', cfg.id);
    to.searchParams.set('redirect_uri', `${cfg.origin}/api/auth/callback`);
    to.searchParams.set('state', state);
    return redirect(to.href, [cookie(STATE, state, 900)]);
  }

  if (action === 'callback' && req.method === 'GET') {
    const clear = cookie(STATE, '', 0);
    const back = (why) => redirect(`${cfg.origin}/?connect=${why}`, [clear]);
    if (!same(url.searchParams.get('state'), readCookie(req, STATE))) return back('expired');
    if (url.searchParams.get('error')) return back('declined');
    const code = url.searchParams.get('code');
    if (!code) return back('failed');
    const t = await askHevy({ grant_type: 'authorization_code', code }, cfg, fetcher);
    if (typeof t === 'string') return back('failed');
    return redirect(`${cfg.origin}/`, [clear, cookie(SESSION, seal(toSession(t), cfg.key), SESSION_AGE)]);
  }

  // Everything below changes state or hands out a token: same-origin script calls only.
  if (req.method !== 'POST') return json(405, { code: 'method' });
  const origin = req.headers.get('origin');
  if (req.headers.get('x-core-sample') !== '1' || (origin && origin !== cfg.origin)) return json(403, { code: 'origin' });

  if (action === 'logout') return json(200, { ok: true }, [cookie(SESSION, '', 0)]);

  if (action === 'token') {
    const s = open(readCookie(req, SESSION) ?? '', cfg.key);
    if (!s) return json(401, { code: 'signed-out' });
    const { stale } = await req.json().catch(() => ({}));
    const reply = (v) => ({ access_token: v.a, expires_at: v.x, username: v.u });
    if (s.x - Date.now() > EARLY && s.a !== stale) return json(200, reply(s));
    const t = await askHevy({ grant_type: 'refresh_token', refresh_token: s.r }, cfg, fetcher);
    if (t === 'refused') return json(401, { code: 'signed-out' }, [cookie(SESSION, '', 0)]);
    if (t === 'down') return json(503, { code: 'unavailable' });
    const next = toSession(t, s);
    return json(200, reply(next), [cookie(SESSION, seal(next, cfg.key), SESSION_AGE)]);
  }
  return json(404, { code: 'unknown' });
}
