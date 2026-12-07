import type { CredentialPolicy } from '../features/auth/credentialPolicy';

export const pinPolicy: CredentialPolicy = {
  mode: 'PIN',
  minLength: 4,
  maxLength: 4,
  digitsOnly: true,
  policyVersion: 'PIN:4:4:ASCII:v1',
  lengthUnit: 'UNICODE_CODE_POINTS',
  blankAllowed: false,
  preserveWhitespace: true,
  existingCredential: { minLength: 4, maxLength: 4, digitsOnly: true },
};
export const passwordPolicy: CredentialPolicy = {
  ...pinPolicy,
  mode: 'PASSWORD',
  minLength: 12,
  maxLength: 128,
  digitsOnly: false,
  policyVersion: 'PASSWORD:12:128:CODE_POINTS:v1',
  existingCredential: { minLength: 12, maxLength: 128, digitsOnly: false },
};
