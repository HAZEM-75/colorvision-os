// Which browser origins may call the functions. Pure, tested in tests/unit/cors.test.ts.

// Used only while APP_ORIGIN is not set. A hosted project without it therefore refuses every browser.
// 5173: npm run dev. 5400: Playwright.
const LOCAL = 'http://localhost:5173,http://127.0.0.1:5173,http://127.0.0.1:5400';

// APP_ORIGIN: one origin, or several with commas, such as https://app.example.com
export const allowedOrigins = (setting: string | undefined): string[] =>
  (setting || LOCAL).split(',').map((origin) => origin.trim().replace(/\/$/, ''));

// Calls without an Origin header (scripts, tests) are not from a browser page: CORS has no say, the token check does.
export const isAllowed = (origin: string | null, allowed: string[]): boolean =>
  origin === null || allowed.includes(origin);

export const corsHeaders = (origin: string | null, allowed: string[]): Record<string, string> => ({
  ...(origin !== null && allowed.includes(origin) ? { 'Access-Control-Allow-Origin': origin } : {}),
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  Vary: 'Origin',
});
