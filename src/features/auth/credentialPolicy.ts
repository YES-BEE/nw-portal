import { apiClient } from '../../api/client';

export interface CredentialRules {
  minLength: number;
  maxLength: number;
  digitsOnly: boolean;
}
export interface CredentialPolicy extends CredentialRules {
  mode: 'PIN' | 'PASSWORD';
  policyVersion: string;
  lengthUnit: 'UNICODE_CODE_POINTS';
  blankAllowed: false;
  preserveWhitespace: true;
  existingCredential: CredentialRules;
}
function isRules(value: unknown): value is CredentialRules {
  if (!value || typeof value !== 'object') return false;
  const rules = value as CredentialRules;
  return (
    Number.isInteger(rules.minLength) &&
    Number.isInteger(rules.maxLength) &&
    rules.minLength >= 1 &&
    rules.maxLength <= 1024 &&
    rules.maxLength >= rules.minLength &&
    typeof rules.digitsOnly === 'boolean'
  );
}
export function isCredentialPolicy(value: unknown): value is CredentialPolicy {
  if (!isRules(value)) return false;
  const policy = value as CredentialPolicy;
  return (
    ((policy.mode === 'PASSWORD' && !policy.digitsOnly) ||
      (policy.mode === 'PIN' &&
        policy.minLength === 4 &&
        policy.maxLength === 4 &&
        policy.digitsOnly)) &&
    typeof policy.policyVersion === 'string' &&
    !!policy.policyVersion.trim() &&
    policy.lengthUnit === 'UNICODE_CODE_POINTS' &&
    policy.blankAllowed === false &&
    policy.preserveWhitespace === true &&
    isRules(policy.existingCredential) &&
    policy.existingCredential.minLength === policy.minLength &&
    policy.existingCredential.maxLength === policy.maxLength &&
    policy.existingCredential.digitsOnly === policy.digitsOnly
  );
}
export function isValidCredential(
  value: string,
  rules: CredentialRules | null | undefined,
) {
  if (!rules || !value.trim()) return false;
  const length = Array.from(value).length;
  return (
    length >= rules.minLength &&
    length <= rules.maxLength &&
    (!rules.digitsOnly || /^[0-9]+$/.test(value))
  );
}
export async function getCredentialPolicy(
  signal?: AbortSignal,
): Promise<CredentialPolicy> {
  const response = await apiClient.get<unknown>('auth/credential-policy', {
    signal,
    timeout: 10000,
  });
  if (response.status !== 200 || !isCredentialPolicy(response.data))
    throw new Error('Invalid credential policy response');
  return response.data;
}
