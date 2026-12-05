import { useEffect, useId, useRef, useState } from 'react';
import {
  Alert,
  AlertTitle,
  Box,
  Button,
  FormLabel,
  Stack,
  Typography,
} from '@mui/material';
import { useTranslation } from 'react-i18next';
import { PasswordField } from '../../components/PasswordField';
import { isValidPin } from '../../components/pinValidation';
import { signOut } from '../auth/session';
import { resetUserPassword } from './usersApi';
import { UsersError } from './usersFailure';
import type { UsersFailure } from './types';

export function UserPinReset({
  userId,
  disabled,
  onBusyChange,
  onReload,
}: {
  userId: string;
  disabled: boolean;
  onBusyChange: (busy: boolean) => void;
  onReload?: () => void;
}) {
  const { t } = useTranslation('translation');
  const inputId = useId();
  const [pin, setPin] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [success, setSuccess] = useState(false);
  const [failure, setFailure] = useState<UsersFailure | null>(null);
  const pending = useRef<AbortController | null>(null);
  useEffect(() => () => pending.current?.abort(), []);
  const error =
    failure?.fieldErrors?.temporaryPassword ||
    (submitted && !isValidPin(pin) ? t('pin.invalid') : undefined);
  const unavailable =
    disabled ||
    saving ||
    failure?.action === 'signIn' ||
    failure?.action === 'reload' ||
    failure?.kind === 'access';
  async function reset() {
    if (pending.current || unavailable) return;
    setSubmitted(true);
    setSuccess(false);
    if (!isValidPin(pin)) return;
    const controller = new AbortController();
    pending.current = controller;
    setSaving(true);
    onBusyChange(true);
    setFailure(null);
    try {
      await resetUserPassword(
        userId,
        { temporaryPassword: pin },
        controller.signal,
      );
      if (!controller.signal.aborted) {
        setPin('');
        setSubmitted(false);
        setSuccess(true);
      }
    } catch (error: unknown) {
      if (!controller.signal.aborted)
        setFailure(
          error instanceof UsersError
            ? error.failure
            : { kind: 'network', action: 'retry' },
        );
    } finally {
      pending.current = null;
      if (!controller.signal.aborted) {
        setSaving(false);
        onBusyChange(false);
      }
    }
  }
  return (
    <Box
      component="section"
      aria-labelledby="user-pin-reset-title"
      sx={{ mt: 3, pt: 3, borderTop: 1, borderColor: 'divider' }}
      onKeyDown={(event) => {
        if (event.key === 'Enter' && event.target instanceof HTMLInputElement) {
          event.preventDefault();
          void reset();
        }
      }}
    >
      <Typography
        component="h3"
        id="user-pin-reset-title"
        variant="subtitle1"
        sx={{ fontWeight: 600 }}
      >
        {t('access.users.resetPin.title')}
      </Typography>
      <Typography
        variant="body2"
        color="text.secondary"
        sx={{ mt: 0.5, mb: 2 }}
      >
        {t('access.users.resetPin.description')}
      </Typography>
      <FormLabel
        htmlFor={inputId}
        required
        error={!!error}
        disabled={unavailable}
        sx={{ display: 'block', mb: 1.25, fontSize: 13, fontWeight: 700 }}
      >
        {t('access.users.resetPin.label')}
      </FormLabel>
      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        spacing={2}
        sx={{ alignItems: 'flex-start' }}
      >
        <PasswordField
          id={inputId}
          placeholder={t('access.users.resetPin.placeholder')}
          autoComplete="new-password"
          value={pin}
          disabled={unavailable}
          error={!!error}
          helperText={error}
          onChange={(value) => {
            setPin(value);
            setSuccess(false);
            setFailure((current) =>
              current?.action === 'signIn' ||
              current?.action === 'reload' ||
              current?.kind === 'access'
                ? current
                : null,
            );
          }}
          sx={{
            width: { xs: '100%', sm: 320 },
            '& .MuiOutlinedInput-root': { height: 47, minHeight: 47 },
            '& .MuiOutlinedInput-input': {
              height: '100%',
              boxSizing: 'border-box',
              py: 0,
            },
          }}
        />
        <Button
          type="button"
          variant="outlined"
          sx={{ height: 47, minHeight: 47, whiteSpace: 'nowrap' }}
          disabled={unavailable}
          onClick={() => {
            void reset();
          }}
        >
          {t(
            saving
              ? 'access.users.resetPin.saving'
              : 'access.users.resetPin.submit',
          )}
        </Button>
      </Stack>
      {success && (
        <Alert severity="success" sx={{ mt: 2 }}>
          {t('access.users.resetPin.success')}
        </Alert>
      )}
      {failure && (
        <Alert
          severity="error"
          sx={{ mt: 2 }}
          action={
            failure.action === 'signIn' ? (
              <Button type="button" color="inherit" onClick={signOut}>
                {t('startup.signIn')}
              </Button>
            ) : failure.action === 'reload' && onReload ? (
              <Button type="button" color="inherit" onClick={onReload}>
                {t('access.users.reload')}
              </Button>
            ) : undefined
          }
        >
          <AlertTitle>{t('access.users.resetPin.failure')}</AlertTitle>
          {failure.message ||
            t(`access.users.failures.${failure.kind}.description`)}
        </Alert>
      )}
    </Box>
  );
}
