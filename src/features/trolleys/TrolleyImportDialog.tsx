import { useEffect, useRef, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  LinearProgress,
  Stack,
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
import UploadFileOutlinedIcon from '@mui/icons-material/UploadFileOutlined';
import FileDownloadOutlinedIcon from '@mui/icons-material/FileDownloadOutlined';
import AttachFileOutlinedIcon from '@mui/icons-material/AttachFileOutlined';
import en from '../../i18n/locales/en.json';
import { useSession } from '../auth/useSession';
import {
  checkImportFile,
  confirmImport,
  downloadImportReport,
  downloadImportTemplate,
  getImport,
  getImportRows,
  uploadImport,
} from './trolleyImportApi';
import type { ImportRows, TrolleyImport } from './trolleyImportApi';

const message = (error: unknown) =>
  error instanceof Error ? error.message : 'Import request failed. Try again.';
function saveFile(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function TrolleyImportDialog({
  onClose,
  onSaved,
}: {
  onClose: () => void;
  onSaved: () => void;
}) {
  const { t } = useTranslation();
  const text = (
    key: Exclude<keyof typeof en.trolleys.imports, 'summary'>,
    options?: Record<string, string | number>,
  ) => t(`trolleys.imports.${key}`, options || {});
  const session = useSession();
  const storageKey = session?.profile?.id
    ? `nw-trolley-create-${session.profile.id}`
    : null;
  const [file, setFile] = useState<File | null>(null);
  const [batch, setBatch] = useState<TrolleyImport | null>(null);
  const [rowState, setRowState] = useState<{
    key: string;
    data?: ImportRows;
    error?: string;
  } | null>(null);
  const [page, setPage] = useState(0);
  const [failure, setFailure] = useState<string | null>(null);
  const [working, setWorking] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [resumeId, setResumeId] = useState(() => {
    try {
      return storageKey ? sessionStorage.getItem(storageKey) || '' : '';
    } catch {
      return '';
    }
  });
  const pending = useRef<AbortController | null>(null);
  const notified = useRef<string | null>(null);
  const savedCallback = useRef(onSaved);
  useEffect(() => {
    savedCallback.current = onSaved;
  }, [onSaved]);
  useEffect(() => () => pending.current?.abort(), []);
  const busy = batch?.state === 'PROCESSING' || batch?.state === 'COMMITTING';
  const rowsKey = `${batch?.id}:${batch?.revision}:${page}`;
  const rows = rowState?.key === rowsKey ? rowState.data : null;
  const rowFailure = rowState?.key === rowsKey ? rowState.error : null;
  useEffect(() => {
    if (batch?.state !== 'COMMITTED' || notified.current === batch.id) return;
    notified.current = batch.id;
    savedCallback.current();
    if (storageKey) {
      try {
        sessionStorage.removeItem(storageKey);
      } catch {
        /* Result remains on the server. */
      }
    }
  }, [batch, storageKey]);
  useEffect(() => {
    if (!batch || !busy) return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    const poll = async () => {
      try {
        const next = await getImport(batch.id, controller.signal);
        if (!controller.signal.aborted) {
          setBatch(next);
          setFailure(null);
        }
      } catch (error) {
        if (!controller.signal.aborted) setFailure(message(error));
      }
      if (!controller.signal.aborted)
        timer = setTimeout(() => void poll(), 2000);
    };
    timer = setTimeout(() => void poll(), 1000);
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [batch, busy]);
  useEffect(() => {
    if (
      !batch ||
      busy ||
      !batch.errorRows ||
      batch.state === 'FAILED' ||
      batch.state === 'EXPIRED' ||
      batch.state === 'COMMITTED'
    ) {
      return;
    }
    const controller = new AbortController();
    void getImportRows(batch.id, page, 'errors', controller.signal).then(
      (value) => {
        if (!controller.signal.aborted)
          setRowState({ key: rowsKey, data: value });
      },
      (error) => {
        if (!controller.signal.aborted)
          setRowState({ key: rowsKey, error: message(error) });
      },
    );
    return () => controller.abort();
  }, [batch, busy, page, rowsKey]);

  useEffect(() => {
    if (!resumeId || file || batch) return;
    const controller = new AbortController();
    void getImport(resumeId, controller.signal).then(
      (value) => {
        if (!controller.signal.aborted && value.mode === 'CREATE')
          setBatch(value);
      },
      (error) => {
        if (!controller.signal.aborted) setFailure(message(error));
      },
    );
    return () => controller.abort();
  }, [resumeId, file, batch]);

  function close() {
    if (working) return;
    if (
      failure ||
      rowFailure ||
      batch?.errorRows ||
      (batch && ['NEEDS_CORRECTION', 'FAILED', 'EXPIRED'].includes(batch.state))
    ) {
      if (storageKey) {
        try {
          sessionStorage.removeItem(storageKey);
        } catch {
          /* Local form state still resets when storage is unavailable. */
        }
      }
      setResumeId('');
      setFile(null);
      setBatch(null);
      setRowState(null);
      setPage(0);
      setFailure(null);
      setProgress(0);
    }
    onClose();
  }

  function selectFile(selected: File | null) {
    if (working || busy) return;
    setResumeId('');
    setFile(selected);
    setBatch(null);
    setRowState(null);
    setPage(0);
    setFailure(selected ? checkImportFile(selected) : null);
  }
  function remember(value: TrolleyImport) {
    setBatch(value);
    setResumeId(value.id);
    if (storageKey) {
      try {
        sessionStorage.setItem(storageKey, value.id);
      } catch {
        /* Status remains available while this dialog is open. */
      }
    }
  }
  async function upload() {
    if (!file || pending.current) return;
    const error = checkImportFile(file);
    if (error) {
      setFailure(error);
      return;
    }
    const controller = new AbortController();
    pending.current = controller;
    setWorking(true);
    setProgress(0);
    setFailure(null);
    try {
      remember(
        await uploadImport(file, 'CREATE', controller.signal, setProgress),
      );
    } catch (error) {
      if (!controller.signal.aborted) setFailure(message(error));
    } finally {
      pending.current = null;
      setWorking(false);
    }
  }
  async function confirm() {
    if (!batch || batch.state !== 'READY' || batch.errorRows || pending.current)
      return;
    const controller = new AbortController();
    pending.current = controller;
    setWorking(true);
    setFailure(null);
    try {
      setBatch(
        await confirmImport(batch.id, batch.revision, controller.signal),
      );
    } catch (error) {
      if (!controller.signal.aborted) setFailure(message(error));
    } finally {
      pending.current = null;
      setWorking(false);
    }
  }
  async function status() {
    const id = batch?.id;
    if (!id || pending.current) return;
    const controller = new AbortController();
    pending.current = controller;
    setWorking(true);
    setFailure(null);
    try {
      remember(await getImport(id, controller.signal));
    } catch (error) {
      if (!controller.signal.aborted) setFailure(message(error));
    } finally {
      pending.current = null;
      setWorking(false);
    }
  }
  async function download(report: boolean) {
    if (downloading) return;
    setDownloading(true);
    setFailure(null);
    try {
      const blob =
        report && batch
          ? await downloadImportReport(batch.id)
          : await downloadImportTemplate();
      saveFile(
        blob,
        report ? 'trolley-validation.xlsx' : 'trolley-import-template.xlsx',
      );
    } catch (error) {
      setFailure(message(error));
    } finally {
      setDownloading(false);
    }
  }

  return (
    <Dialog
      open
      fullWidth
      maxWidth={batch?.errorRows ? 'md' : 'sm'}
      slotProps={{
        paper: {
          sx: {
            borderRadius: 2,
            maxHeight: 'calc(100dvh - 32px)',
            m: 2,
            width: 'calc(100% - 32px)',
            '& .MuiButton-root': {
              minHeight: 32,
              py: 0.5,
              px: 1.5,
              fontSize: 12,
            },
            '& .MuiAlert-root': { py: 0.75, px: 1.25, borderRadius: 1 },
            '& .MuiAlert-message': { fontSize: 12 },
          },
        },
      }}
      onClose={working ? undefined : close}
      aria-labelledby="trolley-import-title"
    >
      <DialogTitle id="trolley-import-title" sx={{ m: 0, p: 2 }}>
        <Stack direction="row" spacing={1.25} sx={{ alignItems: 'center' }}>
          <Box
            sx={{
              display: 'grid',
              placeItems: 'center',
              width: 32,
              height: 32,
              borderRadius: 1,
              bgcolor: '#edf3ff',
              color: '#163d77',
            }}
          >
            <UploadFileOutlinedIcon sx={{ fontSize: 19 }} />
          </Box>
          <Typography
            component="span"
            sx={{ fontSize: 16, fontWeight: 700, color: '#091832' }}
          >
            {text('title')}
          </Typography>
        </Stack>
      </DialogTitle>
      <DialogContent dividers sx={{ p: 2 }}>
        <Stack spacing={1.5}>
          {failure && <Alert severity="error">{failure}</Alert>}
          <Box
            sx={{
              p: 1.5,
              border: '1px solid',
              borderColor: 'divider',
              borderRadius: 1.5,
              bgcolor: '#f8fafc',
            }}
          >
            <Stack
              direction="row"
              sx={{
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 1,
                mb: 1,
              }}
            >
              <Typography sx={{ fontSize: 12, fontWeight: 700 }}>
                {text('file')}
              </Typography>
              <Button
                size="small"
                startIcon={<FileDownloadOutlinedIcon sx={{ fontSize: 16 }} />}
                disabled={downloading}
                onClick={() => void download(false)}
                sx={{ fontSize: 11, minHeight: 28, px: 0.5 }}
              >
                {text('template')}
              </Button>
            </Stack>
            <Stack
              direction={{ xs: 'column', sm: 'row' }}
              spacing={1}
              sx={{ alignItems: { xs: 'stretch', sm: 'center' } }}
            >
              <Button
                component="label"
                variant="contained"
                disabled={working || busy}
                startIcon={<AttachFileOutlinedIcon sx={{ fontSize: 16 }} />}
                sx={{ flexShrink: 0 }}
              >
                {text('chooseFile')}
                <Box
                  component="input"
                  aria-label={text('file')}
                  type="file"
                  accept=".xlsx"
                  disabled={working || busy}
                  onChange={(e) => selectFile(e.target.files?.[0] || null)}
                  sx={{
                    position: 'absolute',
                    width: 1,
                    height: 1,
                    p: 0,
                    overflow: 'hidden',
                    clipPath: 'inset(50%)',
                    whiteSpace: 'nowrap',
                  }}
                />
              </Button>
              <Typography
                variant="body2"
                title={file?.name || batch?.filename || ''}
                noWrap
                sx={{
                  flex: 1,
                  minWidth: 0,
                  color: file || batch ? 'text.primary' : 'text.secondary',
                  fontSize: 12,
                }}
              >
                {file?.name || batch?.filename || text('noFile')}
              </Typography>
            </Stack>
            <Stack
              direction={{ xs: 'column', sm: 'row' }}
              spacing={1}
              sx={{
                mt: 1.25,
                justifyContent: 'space-between',
                alignItems: { xs: 'stretch', sm: 'center' },
              }}
            >
              <Typography
                variant="caption"
                color="text.secondary"
                sx={{ fontSize: 11 }}
              >
                {text('limits')}
              </Typography>
              <Button
                variant="contained"
                disabled={!file || working || busy || !!checkImportFile(file)}
                onClick={() => void upload()}
                startIcon={<UploadFileOutlinedIcon sx={{ fontSize: 17 }} />}
                sx={{ flexShrink: 0 }}
              >
                {text('upload')}
              </Button>
            </Stack>
          </Box>
          {working && !batch && (
            <Box role="status">
              <Typography>
                {text('uploadProgress', { count: progress })}
              </Typography>
              <LinearProgress variant="determinate" value={progress} />
            </Box>
          )}
          {batch && (
            <>
              {batch.message && (
                <Alert
                  severity={batch.state === 'COMMITTED' ? 'info' : 'warning'}
                >
                  {batch.message}
                </Alert>
              )}
              {busy && (
                <Stack role="status" spacing={1}>
                  <LinearProgress />
                  <Typography>
                    {batch.state === 'PROCESSING'
                      ? text('processing', { count: batch.processedRows })
                      : text('committing')}
                  </Typography>
                  <Typography variant="caption">{text('canClose')}</Typography>
                </Stack>
              )}
              {batch.state === 'FAILED' && (
                <Alert severity="error">{text('failed')}</Alert>
              )}
              {batch.state === 'EXPIRED' && (
                <Alert severity="warning">{text('expired')}</Alert>
              )}
              {!busy &&
                batch.state !== 'FAILED' &&
                batch.state !== 'EXPIRED' &&
                batch.state !== 'COMMITTED' && (
                  <>
                    {batch.errorRows > 0 ? (
                      <>
                        <Alert severity="error">
                          {text('errors', { count: batch.errorRows })}.{' '}
                          {text('notSaved')}
                        </Alert>
                        <Button
                          size="small"
                          startIcon={
                            <FileDownloadOutlinedIcon fontSize="small" />
                          }
                          sx={{ alignSelf: 'flex-start' }}
                          disabled={downloading}
                          onClick={() => void download(true)}
                        >
                          {text('report')}
                        </Button>
                        {rowFailure && (
                          <Alert severity="error">{rowFailure}</Alert>
                        )}
                        {!rows && !rowFailure && (
                          <CircularProgress
                            size={24}
                            aria-label={text('loading')}
                          />
                        )}
                        {rows && (
                          <>
                            <TableContainer
                              sx={{
                                maxHeight: 280,
                                border: '1px solid',
                                borderColor: 'divider',
                                borderRadius: 1,
                                '& .MuiTableCell-root': {
                                  py: 0.75,
                                  px: 1,
                                  fontSize: 12,
                                  verticalAlign: 'top',
                                },
                              }}
                            >
                              <Table
                                stickyHeader
                                size="small"
                                aria-label={text('rowsLabel')}
                              >
                                <TableHead
                                  sx={{
                                    '& .MuiTableCell-root': {
                                      bgcolor: '#f1f5fa',
                                      fontWeight: 700,
                                    },
                                  }}
                                >
                                  <TableRow>
                                    {(
                                      [
                                        'excelRow',
                                        'code',
                                        'tagName',
                                        'uid',
                                        'issues',
                                      ] as const
                                    ).map((key) => (
                                      <TableCell key={key}>
                                        {text(key)}
                                      </TableCell>
                                    ))}
                                  </TableRow>
                                </TableHead>
                                <TableBody>
                                  {rows.items.map((row) => (
                                    <TableRow key={row.rowNumber}>
                                      <TableCell>{row.rowNumber}</TableCell>
                                      <TableCell>{row.code}</TableCell>
                                      <TableCell>{row.tagName}</TableCell>
                                      <TableCell>{row.uid}</TableCell>
                                      <TableCell>
                                        {row.issues.length
                                          ? row.issues.map((issue, i) => (
                                              <Box key={i} sx={{ mb: 0.75 }}>
                                                <Typography
                                                  variant="body2"
                                                  color="error"
                                                >
                                                  {issue.field}:{' '}
                                                  <Typography
                                                    component="span"
                                                    variant="inherit"
                                                  >
                                                    {issue.message}
                                                  </Typography>
                                                </Typography>
                                                <Typography variant="body2">
                                                  {issue.correction}
                                                </Typography>
                                              </Box>
                                            ))
                                          : text('rowReady')}
                                      </TableCell>
                                    </TableRow>
                                  ))}
                                </TableBody>
                              </Table>
                            </TableContainer>
                            <TablePagination
                              component="div"
                              count={rows.totalElements}
                              page={page}
                              rowsPerPage={25}
                              rowsPerPageOptions={[25]}
                              onPageChange={(_, n) => setPage(n)}
                            />
                          </>
                        )}
                        <Typography variant="body2">
                          {text('correctionHint')}
                        </Typography>
                      </>
                    ) : batch.state === 'READY' ? (
                      <Alert severity="success">
                        {text('validated', { count: batch.totalRows })}
                      </Alert>
                    ) : null}
                  </>
                )}
              {batch.state === 'COMMITTED' && (
                <Alert severity="success">
                  <Stack>
                    <Typography sx={{ fontWeight: 600 }}>
                      {text('completed')}
                    </Typography>
                    <Typography>
                      {text('result', {
                        created: batch.created || 0,
                        registered: batch.registered || 0,
                        tagged: batch.tagged || 0,
                        unchanged: batch.unchanged || 0,
                      })}
                    </Typography>
                    {batch.operator && (
                      <Typography variant="body2">
                        {batch.operator} ·{' '}
                        {batch.completedAt
                          ? new Date(batch.completedAt).toLocaleString()
                          : ''}
                      </Typography>
                    )}
                  </Stack>
                </Alert>
              )}
              {(failure || rowFailure) && (
                <Button disabled={working} onClick={() => void status()}>
                  {text('checkStatus')}
                </Button>
              )}
            </>
          )}
        </Stack>
      </DialogContent>
      <DialogActions
        sx={{
          p: 1.5,
          gap: 0.75,
          bgcolor: '#f8fafc',
          borderTop: '1px solid',
          borderColor: 'divider',
        }}
      >
        <Button variant="outlined" disabled={working} onClick={close}>
          {text('close')}
        </Button>
        {batch && batch.state !== 'COMMITTED' && (
          <Button
            variant="contained"
            disabled={
              working ||
              batch.state !== 'READY' ||
              !!batch.errorRows ||
              !!rowFailure
            }
            onClick={() => void confirm()}
          >
            {text('confirm')}
          </Button>
        )}
      </DialogActions>
    </Dialog>
  );
}
