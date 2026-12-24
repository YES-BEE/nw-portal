import { useCallback, useEffect, useState } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  Alert,
  AlertTitle,
  Box,
  Button,
  Chip,
  CircularProgress,
  MenuItem,
  Paper,
  Snackbar,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TablePagination,
  TableRow,
  TextField,
  Typography,
} from '@mui/material';
import { usePagedList } from '../../api/usePagedList';
import type { ListQuery } from '../../api/collections';
import { ManagementHeader } from './ManagementScaffold';
import { createUser, getUsersPage } from './usersApi';
import { getAccessRoleOptions } from './accessRolesApi';
import { UserForm } from './UserForm';
import { UsersError } from './usersFailure';
import { signOut } from '../auth/session';
import type { UsersFailure } from './types';
import type { AccessRoleOptionResponse } from './types';

export function UserManagementPage() {
  const { t } = useTranslation();
  const [status, setStatus] = useState('');
  const [role, setRole] = useState('');
  const [roles, setRoles] = useState<AccessRoleOptionResponse[]>([]);
  const [creating, setCreating] = useState(false);
  const [saved, setSaved] = useState(false);
  const load = useCallback(
    (query: ListQuery, signal?: AbortSignal) =>
      getUsersPage(
        { ...query, ...(status ? { status } : {}), ...(role ? { role } : {}) },
        signal,
      ),
    [status, role],
  );
  const list = usePagedList(load);
  useEffect(() => {
    const controller = new AbortController();
    getAccessRoleOptions(controller.signal).then(
      (value) => {
        if (!controller.signal.aborted) setRoles(value);
      },
      () => {},
    );
    return () => controller.abort();
  }, []);
  const failure: UsersFailure | null =
    list.state.status === 'error'
      ? list.state.error instanceof UsersError
        ? list.state.error.failure
        : { kind: 'network', action: 'retry' }
      : null;
  return (
    <>
      <ManagementHeader
        kind="users"
        onAdd={!creating ? () => setCreating(true) : undefined}
      />
      {failure && (
        <Alert
          severity="error"
          action={
            failure.action === 'signIn' ? (
              <Button onClick={signOut}>{t('startup.signIn')}</Button>
            ) : failure.action === 'retry' ? (
              <Button onClick={list.reload}>{t('startup.retry')}</Button>
            ) : undefined
          }
        >
          <AlertTitle>
            {t(`access.users.failures.${failure.kind}.title`)}
          </AlertTitle>
          {failure.message ||
            t(`access.users.failures.${failure.kind}.description`)}
          {!failure.message && failure.status !== undefined && (
            <Typography variant="caption" sx={{ display: 'block' }}>
              {t('access.users.failureStatus', { status: failure.status })}
            </Typography>
          )}
        </Alert>
      )}
      <Paper variant="outlined" sx={{ borderRadius: 2, overflow: 'hidden' }}>
        <Box sx={{ p: 3 }}>
          <Typography component="h2" variant="h6" sx={{ mb: 2 }}>
            {t('access.users.existing')}
          </Typography>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
            <TextField
              type="search"
              label={t('access.users.search')}
              placeholder={t('access.users.searchPlaceholder')}
              value={list.input}
              onChange={(event) => list.setInput(event.target.value)}
              slotProps={{ htmlInput: { maxLength: 200 } }}
              sx={{ minWidth: 260 }}
            />
            <TextField
              select
              label={t('access.status')}
              value={status}
              sx={{ minWidth: 150 }}
              onChange={(event) => {
                setStatus(event.target.value);
                list.setPage(0);
              }}
            >
              <MenuItem value="">{t('uatUsers.all')}</MenuItem>
              <MenuItem value="ACTIVE">{t('access.active')}</MenuItem>
              <MenuItem value="INACTIVE">{t('access.inactive')}</MenuItem>
            </TextField>
            <TextField
              select
              label={t('access.role')}
              value={role}
              sx={{ minWidth: 200 }}
              onChange={(event) => {
                setRole(event.target.value);
                list.setPage(0);
              }}
            >
              <MenuItem value="">{t('uatUsers.all')}</MenuItem>
              {roles.map((item) => (
                <MenuItem key={item.code} value={item.code}>
                  {item.name}
                </MenuItem>
              ))}
            </TextField>
          </Stack>
        </Box>
        <TableContainer>
          <Table aria-label={t('access.users.existing')}>
            <TableHead>
              <TableRow>
                {['username', 'displayName', 'role', 'status', 'actions'].map(
                  (key) => (
                    <TableCell key={key}>
                      {key === 'displayName'
                        ? t('access.users.displayName')
                        : key === 'username'
                          ? t('access.username')
                          : key === 'role'
                            ? t('access.role')
                            : key === 'status'
                              ? t('access.status')
                              : t('access.actions')}
                    </TableCell>
                  ),
                )}
              </TableRow>
            </TableHead>
            <TableBody>
              {list.state.status === 'loading' && (
                <TableRow>
                  <TableCell colSpan={5} align="center">
                    <CircularProgress aria-label={t('common.loading')} />
                  </TableCell>
                </TableRow>
              )}
              {list.state.status === 'ready' &&
                list.state.data.items.map((user) => (
                  <TableRow key={user.id}>
                    <TableCell component="th" scope="row">
                      {user.username}
                    </TableCell>
                    <TableCell>{user.display_name}</TableCell>
                    <TableCell>
                      {user.role || t('access.users.noRole')}
                    </TableCell>
                    <TableCell>
                      <Chip
                        size="small"
                        variant="outlined"
                        color={user.enabled ? 'success' : 'default'}
                        label={t(
                          user.enabled ? 'access.active' : 'access.inactive',
                        )}
                      />
                    </TableCell>
                    <TableCell>
                      <Button
                        component={RouterLink}
                        to={`/users/${encodeURIComponent(user.id)}`}
                        aria-label={t('access.users.viewNamed', {
                          name: user.username,
                        })}
                      >
                        {t('common.view')}
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              {list.state.status === 'ready' &&
                !list.state.data.items.length && (
                  <TableRow>
                    <TableCell colSpan={5} align="center">
                      {t(
                        list.query.search || status || role
                          ? 'access.users.empty'
                          : 'access.users.noUsers',
                      )}
                    </TableCell>
                  </TableRow>
                )}
            </TableBody>
          </Table>
        </TableContainer>
        {list.state.status === 'ready' && (
          <TablePagination
            component="div"
            count={list.state.data.totalElements}
            page={list.query.page}
            rowsPerPage={list.query.size}
            rowsPerPageOptions={[10, 25, 50, 100]}
            labelRowsPerPage={t('common.pagination.rowsPerPage')}
            labelDisplayedRows={({ from, to, count }) =>
              t('common.pagination.range', { from, to, count })
            }
            getItemAriaLabel={(type) => t(`common.pagination.${type}`)}
            onPageChange={(_, page) => list.setPage(page)}
            onRowsPerPageChange={(event) =>
              list.setSize(Number(event.target.value))
            }
          />
        )}
      </Paper>
      {creating && (
        <UserForm
          onClose={() => setCreating(false)}
          onCreate={async (body, signal) => {
            await createUser(body, signal);
            if (!signal.aborted) {
              setCreating(false);
              setSaved(true);
              list.resetSearch();
              list.reload();
            }
          }}
        />
      )}
      <Snackbar
        open={saved}
        autoHideDuration={3500}
        onClose={() => setSaved(false)}
        message={t('access.saved')}
      />
    </>
  );
}
