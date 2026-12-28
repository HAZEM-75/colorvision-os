import { expect, it } from 'vitest';
import {
  allowedOrigins,
  corsHeaders,
  isAllowed,
} from '../../supabase/functions/_shared/cors';

it('only the configured origins are allowed, compared whole', () => {
  const allowed = allowedOrigins('https://app.example.com/, https://b.example');
  expect(isAllowed('https://app.example.com', allowed)).toBe(true);
  expect(isAllowed('https://b.example', allowed)).toBe(true);
  expect(isAllowed(null, allowed)).toBe(true);
  for (const origin of [
    'null',
    '',
    'http://app.example.com',
    'https://app.example.com.evil.example',
    'http://localhost:5173',
  ]) {
    expect(isAllowed(origin, allowed), origin).toBe(false);
    expect(corsHeaders(origin, allowed)).not.toHaveProperty(
      'Access-Control-Allow-Origin',
    );
  }
  expect(
    corsHeaders('https://b.example', allowed)['Access-Control-Allow-Origin'],
  ).toBe('https://b.example');
});

it('without a setting only local addresses are allowed', () => {
  const allowed = allowedOrigins(undefined);
  expect(isAllowed('http://localhost:5173', allowed)).toBe(true);
  expect(isAllowed('http://127.0.0.1:5400', allowed)).toBe(true);
  expect(isAllowed('https://app.example.com', allowed)).toBe(false);
});
