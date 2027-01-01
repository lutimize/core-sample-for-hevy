import assert from 'node:assert/strict';
import { test } from 'node:test';
// @ts-expect-error plain JavaScript on purpose: it runs unbuilt on the server
import { handleAuth, open, seal } from '../server/auth.js';

const env = { HEVY_CLIENT_ID: 'test-id', HEVY_CLIENT_SECRET: 'test-secret', SESSION_SECRET: 'k'.repeat(40), APP_ORIGIN: 'https://app.test' };
const never = () => assert.fail('must not call Hevy');
const hevy = (status: number, body: object = {}) => {
  const calls: URLSearchParams[] = [];
  const f = async (url: string, init: RequestInit) => {
    assert.equal(url, 'https://hevy.com/api/token');
    calls.push(init.body as URLSearchParams);
    return new Response(JSON.stringify(body), { status });
  };
  return { f, calls };
};
const req = (path: string, init: RequestInit = {}) => new Request(`https://app.test/api/auth/${path}`, init);
const cookies = (res: Response) => res.headers.getSetCookie();
const sessionCookie = (over: object = {}) => `__Host-core=${seal({ a: 'access-1', r: 'refresh-1', x: Date.now() + 3_600_000, u: 'sample', ...over }, env.SESSION_SECRET)}`;
const post = (path: string, headers: Record<string, string> = {}, body = '{}') => req(path, { method: 'POST', headers: { 'x-core-sample': '1', origin: 'https://app.test', ...headers }, body });

test('sealed cookies open with the right key only', () => {
  const s = seal({ a: 1 }, 'x');
  assert.deepEqual(open(s, 'x'), { a: 1 });
  assert.equal(open(s, 'y'), null);
  assert.equal(open(s.slice(0, -2) + 'AA', 'x'), null);
  assert.equal(open('', 'x'), null);
  // {"a":1} with one bit flipped is still valid JSON ({"a":3}), so only the authentication tag can catch it.
  const forged = Buffer.from(s, 'base64url');
  forged[forged.length - 2] ^= 2;
  assert.equal(open(forged.toString('base64url'), 'x'), null);
});

test('without credentials the app says so instead of failing', async () => {
  assert.deepEqual(await (await handleAuth(req('status'), {}, never)).json(), { ready: false });
  assert.equal((await handleAuth(req('login'), {}, never)).status, 503);
  assert.deepEqual(await (await handleAuth(req('status'), { ...env, SESSION_SECRET: 'short' }, never)).json(), { ready: false });
});

test('login sends the user to Hevy with a fresh state', async () => {
  const a = await handleAuth(req('login'), env, never);
  const to = new URL(a.headers.get('location')!);
  assert.equal(to.origin + to.pathname, 'https://hevy.com/oauth/authorize');
  assert.equal(to.searchParams.get('redirect_uri'), 'https://app.test/api/auth/callback');
  assert.equal(to.searchParams.has('client_secret'), false);
  const state = to.searchParams.get('state')!;
  assert.ok(state.length >= 32);
  assert.match(cookies(a)[0], new RegExp(`^__Host-core-state=${state}; .*HttpOnly; Secure; SameSite=Lax`));
  const b = await handleAuth(req('login'), env, never);
  assert.notEqual(new URL(b.headers.get('location')!).searchParams.get('state'), state);
});

test('callback rejects a wrong or missing state before talking to Hevy', async () => {
  for (const [q, cookie] of [['code=c&state=evil', '__Host-core-state=good'], ['code=c&state=', ''], ['code=c', '__Host-core-state=good']]) {
    const res = await handleAuth(req(`callback?${q}`, { headers: { cookie } }), env, never);
    assert.equal(res.headers.get('location'), 'https://app.test/?connect=expired');
  }
});

test('callback trades the code and puts nothing readable in the browser', async () => {
  const { f, calls } = hevy(200, { access_token: 'acc', refresh_token: 'ref', expires_in: 3600, username: 'jo' });
  const res = await handleAuth(req('callback?code=abc&state=good', { headers: { cookie: '__Host-core-state=good' } }), env, f);
  assert.equal(res.headers.get('location'), 'https://app.test/');
  assert.deepEqual(Object.fromEntries(calls[0]), { grant_type: 'authorization_code', code: 'abc', client_id: 'test-id', client_secret: 'test-secret' });
  const c = cookies(res).find((x) => x.startsWith('__Host-core='))!;
  assert.match(c, /HttpOnly; Secure; SameSite=Lax/);
assert.equal(open(c.split(';')[0].slice('__Host-core='.length), 'another key'), null);
  assert.equal(open(c.split(';')[0].slice('__Host-core='.length), env.SESSION_SECRET).r, 'ref');
});

test('declining in Hevy comes back as declined', async () => {
  const res = await handleAuth(req('callback?error=access_denied&state=good', { headers: { cookie: '__Host-core-state=good' } }), env, never);
  assert.equal(res.headers.get('location'), 'https://app.test/?connect=declined');
});

test('a live access token is handed out without a refresh, and the refresh token never is', async () => {
  const res = await handleAuth(post('token', { cookie: sessionCookie() }), env, never);
  const body = await res.json();
  assert.equal(body.access_token, 'access-1');
  assert.equal(JSON.stringify(body).includes('refresh-1'), false);
});

test('an old or refused access token is refreshed once and the new refresh token is saved', async () => {
  for (const [cookie, body] of [[sessionCookie({ x: Date.now() + 60_000 }), '{}'], [sessionCookie(), '{"stale":"access-1"}']]) {
    const { f, calls } = hevy(200, { access_token: 'access-2', refresh_token: 'refresh-2', expires_in: 3600 });
    const res = await handleAuth(post('token', { cookie }, body), env, f);
    assert.equal((await res.json()).access_token, 'access-2');
    assert.equal(calls.length, 1);
    assert.equal(calls[0].get('refresh_token'), 'refresh-1');
    const saved = open(cookies(res)[0].split(';')[0].slice('__Host-core='.length), env.SESSION_SECRET);
    assert.deepEqual([saved.r, saved.u], ['refresh-2', 'sample']);
  }
});

test('Hevy saying no ends the session; Hevy being down does not', async () => {
  const cookie = sessionCookie({ x: 0 });
  const no = await handleAuth(post('token', { cookie }), env, hevy(400).f);
  assert.equal(no.status, 401);
  assert.match(cookies(no)[0], /^__Host-core=; .*Max-Age=0/);
  for (const f of [hevy(502).f, hevy(429).f, async () => { throw new Error('network'); }]) {
    const down = await handleAuth(post('token', { cookie }), env, f);
    assert.equal(down.status, 503);
    assert.equal(cookies(down).length, 0);
  }
});

test('other sites cannot ask for the token or sign the user out', async () => {
  const cookie = sessionCookie();
  for (const action of ['token', 'logout']) {
    assert.equal((await handleAuth(post(action, { cookie, origin: 'https://evil.test' }), env, never)).status, 403);
    assert.equal((await handleAuth(post(action, { cookie, 'x-core-sample': '' }), env, never)).status, 403);
    assert.equal((await handleAuth(req(action, { headers: { cookie } }), env, never)).status, 405);
  }
  assert.match(cookies(await handleAuth(post('logout', { cookie }), env, never))[0], /Max-Age=0/);
});
