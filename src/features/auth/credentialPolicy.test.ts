import { afterEach, expect, it, vi } from 'vitest';
import type { InternalAxiosRequestConfig } from 'axios';
import { apiClient } from '../../api/client';
import { pinPolicy, passwordPolicy } from '../../test/credentialPolicy';
import {
  getCredentialPolicy,
  isCredentialPolicy,
  isValidCredential,
} from './credentialPolicy';
import { loginResponse, meResponse } from '../../test/auth';
import { setAuthenticatedSession } from './session';

vi.unmock('./credentialPolicy');
const originalAdapter = apiClient.defaults.adapter;
afterEach(() => {
  apiClient.defaults.adapter = originalAdapter;
  vi.unstubAllEnvs();
});

it('discovers policy anonymously even when an authenticated session exists', async () => {
  vi.stubEnv('VITE_API_BASE_URL', 'http://backend.test');
  vi.stubEnv('VITE_API_VERSION', 'v1');
  setAuthenticatedSession({
    user: {
      id: meResponse.id,
      username: 'admin',
      role: 'NW',
      status: 'Active',
    },
    modules: [],
    authentication: loginResponse,
    expiresAt: Date.now() + 600000,
  });
  const adapter = vi.fn(async (config: InternalAxiosRequestConfig) => {
    expect(config.headers.get('Authorization')).toBeFalsy();
    // The backend supplies Cache-Control: no-store. A request-side cache header
    // is not allowed by its CORS configuration.
    expect(config.headers.get('Cache-Control')).toBeUndefined();
    expect(apiClient.getUri(config)).toBe(
      'http://backend.test/api/v1/auth/credential-policy',
    );
    return {
      config,
      data: pinPolicy,
      status: 200,
      statusText: '',
      headers: {},
    };
  });
  apiClient.defaults.adapter = adapter;
  await expect(getCredentialPolicy()).resolves.toEqual(pinPolicy);
  expect(adapter).toHaveBeenCalledOnce();
});
it.each([
  {},
  { ...pinPolicy, mode: 'OTHER' },
  { ...pinPolicy, digitsOnly: false },
  { ...passwordPolicy, minLength: 129 },
  { ...passwordPolicy, maxLength: 1025 },
  { ...passwordPolicy, preserveWhitespace: false },
  { ...pinPolicy, policyVersion: '' },
  {
    ...pinPolicy,
    existingCredential: { minLength: 1, maxLength: 1024, digitsOnly: false },
  },
  {
    ...passwordPolicy,
    existingCredential: {
      ...passwordPolicy.existingCredential,
      maxLength: 256,
    },
  },
])('rejects an incompatible policy %j', (policy) => {
  expect(isCredentialPolicy(policy)).toBe(false);
});
it('applies matching rules to existing and new credentials in each factory mode', () => {
  expect(isCredentialPolicy(pinPolicy)).toBe(true);
  expect(isCredentialPolicy(passwordPolicy)).toBe(true);
  expect(isValidCredential('0042', pinPolicy)).toBe(true);
  for (const value of ['123', '12345', '１２３４', ' 123', 'abcd'])
    expect(isValidCredential(value, pinPolicy)).toBe(false);
  expect(
    isValidCredential(' old text secret ', pinPolicy.existingCredential),
  ).toBe(false);
  expect(isValidCredential('0042', passwordPolicy.existingCredential)).toBe(
    false,
  );
  expect(isValidCredential('0042', passwordPolicy)).toBe(false);
});
it('counts Unicode code points, preserves whitespace, rejects blank and oversized values', () => {
  const rules = { ...passwordPolicy, minLength: 3, maxLength: 3 };
  expect(isValidCredential('😀😀😀', rules)).toBe(true);
  expect(isValidCredential(' 😀 ', rules)).toBe(true);
  expect(isValidCredential('   ', rules)).toBe(false);
  expect(isValidCredential('😀😀😀😀', rules)).toBe(false);
  expect(
    isValidCredential('😀'.repeat(1024), {
      minLength: 1,
      maxLength: 1024,
      digitsOnly: false,
    }),
  ).toBe(true);
  expect(
    isValidCredential('😀'.repeat(1025), {
      minLength: 1,
      maxLength: 1024,
      digitsOnly: false,
    }),
  ).toBe(false);
  expect(isValidCredential('0042', null)).toBe(false);
});
