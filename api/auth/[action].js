// Vercel function. All the logic is in server/auth.js so that it can be tested and run anywhere.
import { handleAuth } from '../../server/auth.js';

export const GET = (req) => handleAuth(req);
export const POST = (req) => handleAuth(req);
