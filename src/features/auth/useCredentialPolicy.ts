import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getCredentialPolicy } from './credentialPolicy';
import type { CredentialPolicy } from './credentialPolicy';

// Fetch on each credential form entry. Never persist or infer policy on failure.
export function useCredentialPolicy(enabled = true) {
  const { t } = useTranslation('translation');
  const [policy, setPolicy] = useState<CredentialPolicy | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    void getCredentialPolicy(controller.signal)
      .then((value) => {
        if (!controller.signal.aborted) setPolicy(value);
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, [attempt, enabled]);
  return {
    policy,
    failed,
    retry: () => {
      setFailed(false);
      setPolicy(null);
      setAttempt((value) => value + 1);
    },
    text: (key: Parameters<typeof t>[0]) => {
      const value = String(t(key));
      return policy?.mode === 'PASSWORD'
        ? value
            .replace(/4-digit /g, '')
            .replace(/\bPIN\b/g, 'password')
            .replace('a initial password', 'an initial password')
        : value;
    },
    existingPlaceholder: t(
      policy?.mode === 'PASSWORD'
        ? 'credentialPolicy.existingPasswordPlaceholder'
        : 'credentialPolicy.existingPinPlaceholder',
    ),
    invalid:
      policy?.mode === 'PIN'
        ? t('pin.invalid')
        : t('credentialPolicy.invalid', {
            min: policy?.minLength,
            max: policy?.maxLength,
          }),
  };
}
