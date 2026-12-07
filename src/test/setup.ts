import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach, beforeEach, vi } from 'vitest';
import { pinPolicy } from './credentialPolicy';
import { getCredentialPolicy } from '../features/auth/credentialPolicy';
import '../i18n';
import { signOut } from '../features/auth/session';

// Credential forms use the default deployment policy unless a test overrides it.
// API contract tests unmock this module to exercise real discovery requests.
vi.mock('../features/auth/credentialPolicy', async (importOriginal) => ({
  ...(await importOriginal<
    typeof import('../features/auth/credentialPolicy')
  >()),
  getCredentialPolicy: vi.fn(),
}));
beforeEach(() => {
  if (vi.isMockFunction(getCredentialPolicy))
    vi.mocked(getCredentialPolicy).mockReset().mockResolvedValue(pinPolicy);
});

afterEach(() => {
  cleanup();
  signOut();
});
