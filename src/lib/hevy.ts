import type { ApiTemplate, ApiWorkout } from './types.ts';

const API = 'https://api.hevyapp.com/v1';

export type HevyErrorCode = 'signed-out' | 'rate-limited' | 'routine-limit' | 'unavailable' | 'rejected';
export class HevyError extends Error {
  code: HevyErrorCode;
  constructor(code: HevyErrorCode, message: string) {
    super(message);
    this.code = code;
  }
}

/** Returns a valid access token. `stale` is the token Hevy just refused, if any. */
export type TokenSource = (stale?: string) => Promise<string>;

async function call(path: string, token: TokenSource, init: RequestInit = {}): Promise<Response> {
  let access = await token();
  for (let attempt = 0; ; attempt++) {
    let res: Response;
    try {
      res = await fetch(API + path, { ...init, headers: { ...init.headers, Authorization: `Bearer ${access}` } });
    } catch {
      throw new HevyError('unavailable', 'Hevy could not be reached. Check your connection and try again.');
    }
    if (res.status === 401 && attempt === 0) {
      access = await token(access);
      continue;
    }
    if (res.status === 401) throw new HevyError('signed-out', 'Hevy ended this connection. Connect again to continue.');
    if (res.status === 429) throw new HevyError('rate-limited', 'Hevy allows 1,000 requests every 5 minutes. Wait 5 minutes, then reload.');
    if (res.status >= 500) throw new HevyError('unavailable', 'Hevy is having trouble right now. Try again in a minute.');
    return res;
  }
}

const PARALLEL = 5;

/** Reads every page of a list endpoint. Page 1 tells how many there are. */
async function readAll<T>(
  path: string,
  key: string,
  size: number,
  token: TokenSource,
  onPage?: (done: number, total: number) => void,
): Promise<T[]> {
  const read = async (page: number) => {
    const res = await call(`${path}?page=${page}&pageSize=${size}`, token);
    // An account with nothing logged, or a page that vanished while reading.
    if (res.status === 404) return { items: [] as T[], pages: 0 };
    if (!res.ok) throw new HevyError('rejected', `Hevy refused the request (${res.status}).`);
    const body = await res.json();
    return { items: (body[key] ?? []) as T[], pages: Number(body.page_count) || 0 };
  };
  const first = await read(1);
  const pages: T[][] = [first.items];
  let done = 1;
  let next = 2;
  onPage?.(done, Math.max(first.pages, 1));
  const worker = async () => {
    while (next <= first.pages) {
      const p = next++;
      pages[p - 1] = (await read(p)).items;
      onPage?.(++done, first.pages);
    }
  };
  await Promise.all(Array.from({ length: PARALLEL }, worker));
  return pages.flat();
}

export async function fetchHistory(token: TokenSource, onProgress: (done: number, total: number) => void) {
  const [workouts, templates] = await Promise.all([
    readAll<ApiWorkout>('/workouts', 'workouts', 10, token, onProgress),
    readAll<ApiTemplate>('/exercise_templates', 'exercise_templates', 100, token),
  ]);
  return { workouts, templates };
}

export async function createRoutine(token: TokenSource, body: unknown): Promise<void> {
  const res = await call('/routines', token, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (res.ok) return;
  const err = await res.json().catch(() => ({}));
  if (res.status === 403 && err.error === 'routine-limit-exceeded') {
    throw new HevyError('routine-limit', 'Free Hevy accounts hold 4 routines. Delete one in Hevy, then try again.');
  }
  throw new HevyError('rejected', `Hevy did not save the routine (${res.status}). Nothing was changed.`);
}
