import { useCallback, useState } from 'react';
import {
  Alert,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TablePagination,
  TableRow,
  Typography,
} from '@mui/material';
import { useTranslation } from 'react-i18next';
import { usePagedList } from '../../api/usePagedList';
import type { ListQuery } from '../../api/collections';
import { formatDateTime } from '../../utils/formatDateTime';
import { getUserHistory } from './usersApi';
import type { UserHistoryEvent } from './types';

function HistoryChanges({
  event,
  onClose,
}: {
  event: UserHistoryEvent;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const fields = [
    ...new Set([
      ...Object.keys(event.before ?? {}),
      ...Object.keys(event.after),
    ]),
  ].filter(
    (key) =>
      !['id', 'created_at'].includes(key) &&
      !(
        key === 'enabled' &&
        ('status' in event.after || 'status' in (event.before ?? {}))
      ) &&
      JSON.stringify(event.before?.[key]) !== JSON.stringify(event.after[key]),
  );
  function fieldName(key: string) {
    switch (key) {
      case 'username':
        return t('access.username');
      case 'display_name':
        return t('access.users.displayName');
      case 'role':
        return t('access.role');
      case 'stationAssignments':
        return t('uatUsers.stations');
      case 'processAssignments':
        return t('access.users.processes');
      case 'enabled':
      case 'status':
        return t('access.status');
      case 'must_change_password':
        return t('access.users.mustChangePassword');
      default:
        return key.replaceAll('_', ' ');
    }
  }
  function display(
    value: unknown,
    key: string,
    snapshot: Record<string, unknown> | null,
  ): string {
    if (value === null || value === undefined) return '-';
    if (Array.isArray(value))
      return (
        value.map((item) => display(item, key, snapshot)).join('\n') || '-'
      );
    if (typeof value === 'object') {
      const row = value as Record<string, unknown>;
      if (typeof row.processName === 'string') {
        return row.stationNumber
          ? t('access.users.processOption', {
              name: row.processName,
              station: row.stationNumber,
            })
          : row.processName;
      }
      if (typeof row.stationNumber === 'string') {
        const names = Array.isArray(row.processIds)
          ? row.processIds.map((id) => {
              const processes = snapshot?.processAssignments;
              const process = Array.isArray(processes)
                ? processes.find((item) => item?.processId === id)
                : undefined;
              return process?.processName ?? id;
            })
          : [];
        const detail = row.allProcesses
          ? t('uatUsers.allProcesses')
          : names.join(', ');
        const station =
          typeof row.stationName === 'string' && row.stationName.trim()
            ? row.stationName
            : t('common.notProvided');
        return detail ? `${station}: ${detail}` : station;
      }
      return JSON.stringify(value);
    }
    if (key === 'status' || key === 'enabled') {
      if (value === true || value === 'ACTIVE') return t('access.active');
      if (value === false || value === 'INACTIVE') return t('access.inactive');
    }
    if (typeof value === 'boolean')
      return t(value ? 'access.users.yes' : 'access.users.no');
    return String(value);
  }
  return (
    <Dialog
      open
      onClose={onClose}
      fullWidth
      maxWidth="md"
      aria-labelledby="account-changes-title"
    >
      <DialogTitle id="account-changes-title">
        {t('uatUsers.historyChanges')}
      </DialogTitle>
      <DialogContent>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          {event.event_type.replaceAll('_', ' ')} · {event.actor_name} ·{' '}
          {formatDateTime(event.created_at)}
        </Typography>
        {event.event_type === 'PIN_RESET' && (
          <Typography variant="body2" sx={{ mb: 2 }}>
            {t('uatUsers.pinResetHistory')}
          </Typography>
        )}
        <TableContainer>
          <Table
            size="small"
            aria-label={t('uatUsers.historyChanges')}
            sx={{ tableLayout: 'fixed', minWidth: 420 }}
          >
            <TableHead>
              <TableRow>
                <TableCell sx={{ width: '30%' }}>
                  {t('uatUsers.field')}
                </TableCell>
                <TableCell>{t('uatUsers.before')}</TableCell>
                <TableCell>{t('uatUsers.after')}</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {fields.map((key) => (
                <TableRow key={key}>
                  <TableCell
                    component="th"
                    scope="row"
                    sx={{ overflowWrap: 'anywhere' }}
                  >
                    {fieldName(key)}
                  </TableCell>
                  <TableCell
                    sx={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}
                  >
                    {display(event.before?.[key], key, event.before)}
                  </TableCell>
                  <TableCell
                    sx={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}
                  >
                    {display(event.after[key], key, event.after)}
                  </TableCell>
                </TableRow>
              ))}
              {!fields.length && (
                <TableRow>
                  <TableCell colSpan={3}>
                    {t('uatUsers.noFieldChanges')}
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </TableContainer>
      </DialogContent>
      <DialogActions>
        <Button variant="outlined" onClick={onClose}>
          {t('uatUsers.close')}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

export function UserHistory({
  userId,
  revision,
}: {
  userId: string;
  revision: number;
}) {
  const { t } = useTranslation();
  const [selected, setSelected] = useState<UserHistoryEvent | null>(null);
  const load = useCallback(
    (query: ListQuery, signal?: AbortSignal) => {
      void revision;
      return getUserHistory(userId, query, signal);
    },
    [userId, revision],
  );
  const list = usePagedList(load);
  return (
    <Paper variant="outlined" sx={{ p: 3, mt: 3, overflowX: 'auto' }}>
      <Typography component="h2" variant="h6">
        {t('uatUsers.history')}
      </Typography>
      {list.state.status === 'loading' && (
        <CircularProgress size={24} aria-label={t('common.loading')} />
      )}
      {list.state.status === 'error' && (
        <Alert
          severity="error"
          action={<Button onClick={list.reload}>{t('startup.retry')}</Button>}
        >
          {t('uatUsers.historyFailed')}
        </Alert>
      )}
      {list.state.status === 'ready' && (
        <>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>{t('uatUsers.when')}</TableCell>
                <TableCell>{t('uatUsers.who')}</TableCell>
                <TableCell>{t('uatUsers.event')}</TableCell>
                <TableCell>{t('uatUsers.changes')}</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {list.state.data.items.map((event) => (
                <TableRow key={event.id}>
                  <TableCell sx={{ whiteSpace: 'nowrap' }}>
                    {formatDateTime(event.created_at)}
                  </TableCell>
                  <TableCell>{event.actor_name}</TableCell>
                  <TableCell>{event.event_type.replaceAll('_', ' ')}</TableCell>
                  <TableCell>
                    <Button
                      variant="outlined"
                      size="small"
                      onClick={() => setSelected(event)}
                    >
                      {t('uatUsers.viewChanges')}
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
              {!list.state.data.items.length && (
                <TableRow>
                  <TableCell colSpan={4}>{t('uatUsers.noHistory')}</TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
          <TablePagination
            component="div"
            count={list.state.data.totalElements}
            page={list.query.page}
            rowsPerPage={list.query.size}
            rowsPerPageOptions={[10, 25, 50, 100]}
            onPageChange={(_, page) => list.setPage(page)}
            onRowsPerPageChange={(event) =>
              list.setSize(Number(event.target.value))
            }
          />
        </>
      )}
      {selected && (
        <HistoryChanges event={selected} onClose={() => setSelected(null)} />
      )}
    </Paper>
  );
}
