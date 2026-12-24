import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Box,
  Alert,
  AlertTitle,
  Button,
  Checkbox,
  FormControlLabel,
  FormHelperText,
  Paper,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import type {
  AccessRoleOptionResponse,
  CreateUserRequest,
  UpdateUserRequest,
  UserResponse,
  UsersFailure,
  UserProcessAssignmentRequest,
} from './types';
import { PasswordField } from '../../components/PasswordField';
import { isValidCredential } from '../auth/credentialPolicy';
import { useCredentialPolicy } from '../auth/useCredentialPolicy';
import { CredentialPolicyNotice } from '../auth/CredentialPolicyNotice';
import { UserProcessSelect } from './UserProcessSelect';
import { UserRoleSelect } from './UserRoleSelect';
import { UserPinReset } from './UserPinReset';
import { UsersError } from './usersFailure';
import { signOut } from '../auth/session';

type UserFormProps = { onClose: () => void; onReload?: () => void } & (
  | {
      initial: UserResponse;
      onCreate?: never;
      onUpdate: (body: UpdateUserRequest, signal: AbortSignal) => Promise<void>;
    }
  | {
      initial?: never;
      onUpdate?: never;
      onCreate: (
        body: CreateUserRequest,
        signal: AbortSignal,
      ) => Promise<UserResponse | void>;
    }
);

export function UserForm({
  initial,
  onClose,
  onCreate,
  onUpdate,
  onReload,
}: UserFormProps) {
  const credential = useCredentialPolicy(!!onCreate);
  const { policy } = credential;
  const { t } = useTranslation('translation');
  const [draft, setDraft] = useState({
    username: initial?.username ?? '',
    displayName: initial?.display_name ?? '',
    role: initial?.role ?? '',
    processAssignments: (initial?.processAssignments ?? []).map(
      ({ processId, activeOnShift }): UserProcessAssignmentRequest => ({
        processId,
        activeOnShift,
      }),
    ),
    initialPassword: '',
    active: initial?.enabled ?? true,
  });
  const [roleOptions, setRoleOptions] = useState<AccessRoleOptionResponse[]>(
    [],
  );
  const selectedRole = roleOptions.find((role) => role.code === draft.role);
  const preparationRole =
    draft.role === 'STYLE_CONFIGURATOR' ||
    selectedRole?.pad_workflow === 'PREPARATION_DISPATCH';
  const [processesReady, setProcessesReady] = useState(false);
  const supportsProcessAssignments =
    ['PROCESS_MANAGER', 'SUPERVISOR'].includes(draft.role) ||
    selectedRole?.pad_workflow === 'PROCESS_EXECUTION';
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [resettingPin, setResettingPin] = useState(false);
  const busy = saving || resettingPin;
  const [failure, setFailure] = useState<UsersFailure | null>(null);
  const pending = useRef<AbortController | null>(null);
  const section = useRef<HTMLElement>(null);
  useEffect(() => {
    section.current?.scrollIntoView?.({ behavior: 'instant', block: 'start' });
    return () => pending.current?.abort();
  }, []);
  const requiredErrors = {
    username: !draft.username.trim(),
    displayName: !draft.displayName.trim(),
    initialPassword:
      !!onCreate && !isValidCredential(draft.initialPassword, policy),
    role: !draft.role.trim(),
  };
  const fieldError = (field: keyof typeof requiredErrors) =>
    failure?.fieldErrors?.[field] ||
    (submitted && requiredErrors[field]
      ? field === 'initialPassword' && draft.initialPassword
        ? credential.invalid
        : t(`access.users.required.${field}`)
      : undefined);
  function update(field: keyof typeof requiredErrors, value: string) {
    setDraft((current) => ({
      ...current,
      [field]: value,
      ...(field === 'role' && value !== current.role
        ? { processAssignments: [] }
        : {}),
    }));
    if (field === 'role' && value !== draft.role) setProcessesReady(false);
    setFailure((current) =>
      current
        ? {
            ...current,
            fieldErrors: {
              ...current.fieldErrors,
              [field]: undefined,
              ...(field === 'role' ? { processAssignments: undefined } : {}),
            },
          }
        : null,
    );
  }
  return (
    <Paper
      component="section"
      ref={section}
      aria-labelledby="user-form-title"
      variant="outlined"
      sx={{ p: 3, mt: 3, borderRadius: 2, scrollMarginTop: 84 }}
    >
      <Typography
        id="user-form-title"
        component="h2"
        variant="h6"
        sx={{ mb: 2 }}
      >
        {t(onCreate ? 'access.users.add' : 'access.users.edit')}
      </Typography>
      <Box
        component="form"
        noValidate
        onSubmit={async (event) => {
          event.preventDefault();
          if (
            pending.current ||
            (!!onCreate && !policy) ||
            resettingPin ||
            (supportsProcessAssignments && !processesReady)
          )
            return;
          setSubmitted(true);
          if (Object.values(requiredErrors).some(Boolean)) return;
          const controller = new AbortController();
          pending.current = controller;
          setSaving(true);
          setFailure(null);
          try {
            const body: UpdateUserRequest = {
              username: draft.username.trim(),
              displayName: draft.displayName.trim(),
              role: draft.role,
              processAssignments: preparationRole
                ? []
                : draft.processAssignments,
              status: draft.active ? 'ACTIVE' : 'INACTIVE',
            };
            if (onCreate)
              await onCreate(
                { ...body, initialPassword: draft.initialPassword },
                controller.signal,
              );
            else await onUpdate(body, controller.signal);
          } catch (error: unknown) {
            if (!controller.signal.aborted)
              setFailure(
                error instanceof UsersError
                  ? error.failure
                  : { kind: 'network', action: 'retry' },
              );
          } finally {
            pending.current = null;
            if (!controller.signal.aborted) setSaving(false);
          }
        }}
      >
        <Stack
          direction={{ xs: 'column', md: 'row' }}
          spacing={2.5}
          sx={{ alignItems: 'flex-start' }}
        >
          <TextField
            placeholder={t('access.users.usernamePlaceholder')}
            label={t('access.username')}
            autoFocus
            required
            disabled={busy}
            value={draft.username}
            onChange={(event) => update('username', event.target.value)}
            error={!!fieldError('username')}
            helperText={fieldError('username')}
            sx={{ width: { xs: '100%', md: 320 } }}
          />
          <TextField
            placeholder={t('access.users.displayNamePlaceholder')}
            label={t('access.users.displayName')}
            required
            disabled={busy}
            value={draft.displayName}
            onChange={(event) => update('displayName', event.target.value)}
            error={!!fieldError('displayName')}
            helperText={fieldError('displayName')}
            sx={{ width: { xs: '100%', md: 320 } }}
          />
          <UserRoleSelect
            onOptionsLoaded={setRoleOptions}
            value={draft.role}
            onChange={(role) => update('role', role)}
            disabled={busy}
            errorMessage={fieldError('role')}
          />
        </Stack>
        {supportsProcessAssignments && (
          <UserProcessSelect
            key={draft.role}
            value={draft.processAssignments}
            initial={initial?.processAssignments}
            disabled={busy}
            onReadyChange={setProcessesReady}
            errorMessage={failure?.fieldErrors?.processAssignments}
            onChange={(processAssignments) => {
              setDraft((current) => ({ ...current, processAssignments }));
              setFailure((current) =>
                current
                  ? {
                      ...current,
                      fieldErrors: {
                        ...current.fieldErrors,
                        processAssignments: undefined,
                      },
                    }
                  : null,
              );
            }}
          />
        )}
        {onCreate && !policy && (
          <CredentialPolicyNotice
            failed={credential.failed}
            retry={credential.retry}
          />
        )}
        {onCreate && (
          <PasswordField
            rules={policy ?? undefined}
            placeholder={credential.text(
              'access.users.initialPasswordPlaceholder',
            )}
            label={t('access.users.initialPassword')}
            autoComplete="new-password"
            disabled={busy}
            value={draft.initialPassword}
            onChange={(value) => update('initialPassword', value)}
            error={!!fieldError('initialPassword')}
            helperText={fieldError('initialPassword')}
            sx={{ mt: 2.5, width: { xs: '100%', sm: 320 } }}
          />
        )}
        <Box sx={{ mt: 2 }}>
          <FormControlLabel
            label={t('access.active')}
            sx={{ '& .MuiFormControlLabel-label': { fontSize: 13 } }}
            control={
              <Checkbox
                size="small"
                checked={draft.active}
                disabled={busy}
                onChange={(event) => {
                  setDraft((current) => ({
                    ...current,
                    active: event.target.checked,
                  }));
                  setFailure((current) =>
                    current
                      ? {
                          ...current,
                          fieldErrors: {
                            ...current.fieldErrors,
                            status: undefined,
                          },
                        }
                      : null,
                  );
                }}
              />
            }
          />
          {failure?.fieldErrors?.status && (
            <FormHelperText error>{failure.fieldErrors.status}</FormHelperText>
          )}
        </Box>
        {initial && (
          <UserPinReset
            userId={initial.id}
            disabled={saving}
            onBusyChange={setResettingPin}
            onReload={onReload}
          />
        )}
        {failure && (
          <Alert
            severity="error"
            sx={{ mt: 2 }}
            action={
              failure.action === 'signIn' ? (
                <Button color="inherit" onClick={signOut}>
                  {t('startup.signIn')}
                </Button>
              ) : failure.action === 'reload' && onReload ? (
                <Button color="inherit" onClick={onReload}>
                  {t('access.users.reload')}
                </Button>
              ) : undefined
            }
          >
            <AlertTitle>
              {t(
                onCreate
                  ? 'access.users.createFailure'
                  : 'access.users.updateFailure',
              )}
            </AlertTitle>
            {failure.message ||
              t(`access.users.failures.${failure.kind}.description`)}
            {!supportsProcessAssignments &&
              failure.fieldErrors?.processAssignments && (
                <Typography variant="body2">
                  {failure.fieldErrors.processAssignments}
                </Typography>
              )}
            {!failure.message && failure.status !== undefined && (
              <Typography variant="caption" sx={{ mt: 0.5, display: 'block' }}>
                {t('access.users.failureStatus', { status: failure.status })}
              </Typography>
            )}
          </Alert>
        )}
        <Stack
          direction="row"
          spacing={1.5}
          sx={{ justifyContent: 'flex-end', mt: 3 }}
        >
          <Button variant="outlined" onClick={onClose} disabled={busy}>
            {t('access.cancel')}
          </Button>
          <Button
            type="submit"
            variant="contained"
            disabled={
              busy ||
              (!!onCreate && !policy) ||
              (supportsProcessAssignments && !processesReady)
            }
          >
            {t(
              saving
                ? onCreate
                  ? 'access.users.creating'
                  : 'access.users.saving'
                : 'access.users.save',
            )}
          </Button>
        </Stack>
      </Box>
    </Paper>
  );
}
