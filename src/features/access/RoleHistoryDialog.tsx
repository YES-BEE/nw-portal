import { Fragment, useCallback, useState } from 'react';
import KeyboardArrowDownIcon from '@mui/icons-material/KeyboardArrowDown';
import KeyboardArrowUpIcon from '@mui/icons-material/KeyboardArrowUp';
import {
  Alert,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TablePagination,
  TableRow,
  Box,
  IconButton,
  Tooltip,
} from '@mui/material';
import { useTranslation } from 'react-i18next';
import { usePagedList } from '../../api/usePagedList';
import type { ListQuery } from '../../api/collections';
import { formatDateTime } from '../../utils/formatDateTime';
import { getRoleHistory } from './accessRolesApi';
import type {
  AccessRoleResponse,
  ModuleResponse,
  UserHistoryEvent,
} from './types';

export function RoleHistoryDialog({
  role,
  modules,
  onClose,
}: {
  role: AccessRoleResponse;
  modules: ModuleResponse[];
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const load = useCallback(
    (query: ListQuery, signal?: AbortSignal) =>
      getRoleHistory(role.code, query, signal),
    [role.code],
  );
  const list = usePagedList(load);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  function changedFields(event: UserHistoryEvent) {
    return [
      'modules',
      'pc_access',
      'pad_access',
      'pad_workflow',
      'permissions',
      'active',
    ].filter(
      (key) =>
        JSON.stringify(event.before?.[key]) !==
          JSON.stringify(event.after[key]) &&
        (key in event.after || key in (event.before ?? {})),
    );
  }
  function display(snapshot: Record<string, unknown> | null, key: string) {
    const value = snapshot?.[key];
    if (value === undefined || value === null) return '-';
    if (key === 'pad_workflow')
      return t(
        value === 'PROCESS_EXECUTION'
          ? 'uatRoles.processExecution'
          : 'uatRoles.preparationDispatch',
      );
    if (key === 'modules' && Array.isArray(value)) {
      const names = snapshot?.moduleNames as Record<string, string> | undefined;
      return (
        value
          .map(
            (key) =>
              names?.[key] ??
              modules.find((module) => module.key === key)?.name ??
              String(key),
          )
          .join('\n') || t('access.noAccess')
      );
    }
    if (typeof value === 'boolean')
      return key === 'active'
        ? t(value ? 'access.active' : 'access.inactive')
        : t(value ? 'access.users.yes' : 'access.users.no');
    return Array.isArray(value) ? value.join(', ') : String(value);
  }
  const labels: Record<string, string> = {
    pad_workflow: t('uatRoles.workflow'),
    modules: t('uatRoles.modules'),
    pc_access: t('uatRoles.pcAccess'),
    pad_access: t('uatRoles.padAccess'),
    permissions: t('uatRoles.permissions'),
    active: t('uatRoles.active'),
  };
  return (
    <Dialog
      open
      onClose={onClose}
      fullWidth
      maxWidth="md"
      aria-labelledby="role-history-title"
    >
      <DialogTitle id="role-history-title">
        {t('uatRoles.history')} - {role.name}
      </DialogTitle>
      <DialogContent>
        {list.state.status === 'loading' && (
          <CircularProgress size={24} aria-label={t('common.loading')} />
        )}
        {list.state.status === 'error' && (
          <Alert
            severity="error"
            action={
              <Button
                onClick={() => {
                  setSelectedId(null);
                  list.reload();
                }}
              >
                {t('startup.retry')}
              </Button>
            }
          >
            {t('uatRoles.historyFailed')}
          </Alert>
        )}
        {list.state.status === 'ready' && (
          <>
            <TableContainer>
              <Table size="small" aria-label={t('uatRoles.history')}>
                <TableHead>
                  <TableRow>
                    <TableCell>{t('uatUsers.when')}</TableCell>
                    <TableCell>{t('uatUsers.who')}</TableCell>
                    <TableCell>{t('uatUsers.event')}</TableCell>
                    <TableCell>{t('uatUsers.changes')}</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {list.state.data.items.map((event) => {
                    const expanded = selectedId === event.id;
                    const fields = expanded ? changedFields(event) : [];
                    const detailsId = `role-history-details-${event.id}`;
                    const toggleLabel = t(
                      expanded
                        ? 'uatRoles.hideChanges'
                        : 'uatUsers.viewChanges',
                    );
                    return (
                      <Fragment key={event.id}>
                        <TableRow
                          sx={
                            expanded ? { bgcolor: 'action.hover' } : undefined
                          }
                        >
                          <TableCell sx={{ whiteSpace: 'nowrap' }}>
                            {formatDateTime(event.created_at)}
                          </TableCell>
                          <TableCell>{event.actor_name}</TableCell>
                          <TableCell>
                            {event.event_type.replaceAll('_', ' ')}
                          </TableCell>
                          <TableCell>
                            <Tooltip title={toggleLabel}>
                              <IconButton
                                size="small"
                                aria-label={toggleLabel}
                                aria-expanded={expanded}
                                aria-controls={expanded ? detailsId : undefined}
                                onClick={() =>
                                  setSelectedId(expanded ? null : event.id)
                                }
                              >
                                {expanded ? (
                                  <KeyboardArrowUpIcon />
                                ) : (
                                  <KeyboardArrowDownIcon />
                                )}
                              </IconButton>
                            </Tooltip>
                          </TableCell>
                        </TableRow>
                        {expanded && (
                          <TableRow>
                            <TableCell
                              colSpan={4}
                              sx={{ p: 2, bgcolor: 'action.hover' }}
                            >
                              <Box id={detailsId}>
                                <TableContainer
                                  sx={{
                                    bgcolor: 'background.paper',
                                    border: 1,
                                    borderColor: 'divider',
                                    borderRadius: 1,
                                  }}
                                >
                                  <Table
                                    size="small"
                                    aria-label={t('uatRoles.changes')}
                                    sx={{ tableLayout: 'fixed', minWidth: 420 }}
                                  >
                                    <TableHead>
                                      <TableRow>
                                        <TableCell>
                                          {t('uatUsers.field')}
                                        </TableCell>
                                        <TableCell>
                                          {t('uatUsers.before')}
                                        </TableCell>
                                        <TableCell>
                                          {t('uatUsers.after')}
                                        </TableCell>
                                      </TableRow>
                                    </TableHead>
                                    <TableBody>
                                      {fields.map((key) => (
                                        <TableRow key={key}>
                                          <TableCell component="th" scope="row">
                                            {labels[key]}
                                          </TableCell>
                                          <TableCell
                                            sx={{
                                              whiteSpace: 'pre-wrap',
                                              overflowWrap: 'anywhere',
                                            }}
                                          >
                                            {display(event.before, key)}
                                          </TableCell>
                                          <TableCell
                                            sx={{
                                              whiteSpace: 'pre-wrap',
                                              overflowWrap: 'anywhere',
                                            }}
                                          >
                                            {display(event.after, key)}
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
                              </Box>
                            </TableCell>
                          </TableRow>
                        )}
                      </Fragment>
                    );
                  })}
                  {!list.state.data.items.length && (
                    <TableRow>
                      <TableCell colSpan={4}>
                        {t('uatRoles.noHistory')}
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </TableContainer>
            <TablePagination
              component="div"
              count={list.state.data.totalElements}
              page={list.query.page}
              rowsPerPage={list.query.size}
              rowsPerPageOptions={[10, 25, 50, 100]}
              onPageChange={(_, page) => {
                setSelectedId(null);
                list.setPage(page);
              }}
              onRowsPerPageChange={(event) => {
                setSelectedId(null);
                list.setSize(Number(event.target.value));
              }}
            />
          </>
        )}
      </DialogContent>
      <DialogActions>
        <Button variant="outlined" onClick={onClose}>
          {t('uatUsers.close')}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
