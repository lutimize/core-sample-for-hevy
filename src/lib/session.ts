import { HevyError, type TokenSource } from './hevy.ts';

interface Grant {
  access_token: string;
  expires_at: number;
  username: string | null;
}
let grant: Grant | null = null;

/**
 * The refresh token never reaches the page: it sits in an encrypted, HttpOnly cookie. This asks our
 * server for the current one-hour access token. The lock matters because Hevy's refresh tokens work
 * once, so two tabs must not refresh at the same time.
 */
async function askServer(stale?: string): Promise<Grant | null> {
  const run = async () => {
    let res: Response;
    try {
      res = await fetch('/api/auth/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Core-Sample': '1' },
        body: JSON.stringify({ stale: stale ?? null }),
      });
    } catch {
      throw new HevyError('unavailable', 'The sign-in server could not be reached. Try again in a minute.');
    }
    if (res.status === 401) return null;
    // A static host without the auth functions answers with 404, 405 or an HTML page.
    if (!res.headers.get('content-type')?.includes('json')) return null;
    if (!res.ok) throw new HevyError('unavailable', 'Hevy sign-in is not answering. Your connection is kept; try again in a minute.');
    return (await res.json()) as Grant;
  };
  return navigator.locks ? navigator.locks.request('core-sample-token', run) : run();
}

export async function restore(): Promise<{ username: string | null } | null> {
  grant = await askServer();
  return grant && { username: grant.username };
}

let pending: Promise<Grant | null> | null = null;
export const token: TokenSource = async (stale) => {
  const fresh = grant && grant.expires_at - Date.now() > 60_000 && grant.access_token !== stale;
  if (!fresh) {
    pending ??= askServer(stale).finally(() => (pending = null));
    grant = await pending;
  }
  if (!grant) throw new HevyError('signed-out', 'Hevy ended this connection. Connect again to continue.');
  return grant.access_token;
};

export async function disconnect(): Promise<void> {
  grant = null;
  await fetch('/api/auth/logout', { method: 'POST', headers: { 'X-Core-Sample': '1' } });
}

/** Whether this deployment has a Hevy client id and secret. */
export async function canConnect(): Promise<boolean> {
  try {
    const res = await fetch('/api/auth/status');
    return res.ok && (await res.json()).ready === true;
  } catch {
    return false;
  }
}
