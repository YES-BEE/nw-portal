import { useEffect, useRef, useState } from 'react';
import {
  Alert,
  Button,
  Checkbox,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from '@mui/material';
import { useTranslation } from 'react-i18next';
import {
  confirmLotRemoval,
  getLotAdministration,
  lotsFailure,
  resumeLotProduction,
} from './lotsApi';
import { LotFailureAlert } from './LotFailureAlert';
import { formatQuantity } from './lotAllocation';
import { formatDateTime } from '../../utils/formatDateTime';
import { codeLabel } from './lotDetailLabels';
import type { LotAdministration } from './administrationTypes';
import type { LotResponse, LotsFailure } from './types';

export function LotAdministrationPanel({
  lot,
  onCancel,
  onSaved,
}: {
  lot: LotResponse;
  onCancel: () => void;
  onSaved: () => void;
}) {
  const { t } = useTranslation();
  const [data, setData] = useState<LotAdministration | null>(null);
  const [failure, setFailure] = useState<LotsFailure | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [action, setAction] = useState<'resume' | 'removal' | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    void getLotAdministration(lot.id, controller.signal).then(
      (value) => {
        if (!controller.signal.aborted) setData(value);
      },
      (error) => {
        if (!controller.signal.aborted) setFailure(lotsFailure(error));
      },
    );
    return () => controller.abort();
  }, [lot.id, attempt]);
  const reload = () => {
    setData(null);
    setFailure(null);
    setAttempt((value) => value + 1);
  };
  if (failure)
    return (
      <LotFailureAlert failure={failure} onReload={reload} onRetry={reload} />
    );
  if (!data)
    return (
      <CircularProgress
        size={20}
        aria-label={t('common.loading')}
        sx={{ mb: 3 }}
      />
    );
  const cancelled = lot.status === 'CANCELLED';
  return (
    <>
      {cancelled && (
        <Paper variant="outlined" sx={{ p: 2, mb: 2 }}>
          <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
            {t('lots.administration.cancelledTitle')}
          </Typography>
          <Typography>
            {data.cancellation?.reason ||
              lot.cancellation_reason ||
              t('common.notProvided')}
          </Typography>
          {data.cancellation && (
            <Typography variant="body2" color="text.secondary">
              {formatDateTime(data.cancellation.cancelled_at)}
            </Typography>
          )}
          <Alert severity="info" sx={{ mt: 1.5 }}>
            {t(
              data.resources.length
                ? 'lots.administration.resourcesHeld'
                : 'lots.administration.noResources',
            )}
          </Alert>
          {data.resources.map((resource) => (
            <Typography key={resource.id} variant="body2" sx={{ mt: 1 }}>
              {codeLabel(resource.type)}: {resource.name}
            </Typography>
          ))}
          <Typography variant="body2" sx={{ mt: 1.5 }}>
            {t('lots.administration.physicalLocation')}:{' '}
            {data.recordedLocation.name}
          </Typography>
          {!data.recordedLocation.known && !data.resumeBlockedReason && (
            <Alert severity="warning" sx={{ mt: 1 }}>
              {t('lots.administration.locationUnknown')}
            </Alert>
          )}
          {data.resumeBlockedReason && (
            <Alert severity="warning" sx={{ mt: 1 }}>
              {data.resumeBlockedReason}
            </Alert>
          )}
          {!data.cancellation && (
            <Alert severity="warning" sx={{ mt: 1 }}>
              {t('lots.administration.legacyCancellation')}
            </Alert>
          )}
        </Paper>
      )}
      <Stack
        direction="row"
        spacing={1.5}
        sx={{ justifyContent: 'flex-end', flexWrap: 'wrap', mb: 3 }}
      >
        {!cancelled &&
          lot.status !== 'COMPLETED' &&
          data.permissions.cancel && (
            <Button variant="contained" onClick={onCancel}>
              {t('lots.cancel')}
            </Button>
          )}
        {cancelled &&
          data.permissions.confirmRemoval &&
          data.resources.length > 0 && (
            <Button variant="outlined" onClick={() => setAction('removal')}>
              {t('lots.administration.confirmRemoval')}
            </Button>
          )}
        {cancelled &&
          data.permissions.resume &&
          data.cancellation &&
          data.recordedLocation.known &&
          !data.resumeBlockedReason && (
            <Button variant="contained" onClick={() => setAction('resume')}>
              {t('lots.administration.resume')}
            </Button>
          )}
      </Stack>
      {action && (
        <LotAdministrationDialog
          key={action}
          lot={lot}
          data={data}
          action={action}
          onClose={() => setAction(null)}
          onSaved={onSaved}
        />
      )}
    </>
  );
}
function LotAdministrationDialog({
  lot,
  data,
  action,
  onClose,
  onSaved,
}: {
  lot: LotResponse;
  data: LotAdministration;
  action: 'resume' | 'removal';
  onClose: () => void;
  onSaved: () => void;
}) {
  const { t } = useTranslation();
  const [reason, setReason] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const [confirmed, setConfirmed] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState<LotsFailure | null>(null);
  const pending = useRef<AbortController | null>(null);
  useEffect(() => () => pending.current?.abort(), []);
  const resume = action === 'resume';
  async function save() {
    if (pending.current) return;
    setSubmitted(true);
    if (
      !reason.trim() ||
      (resume
        ? !data.recordedLocation.known || !confirmed
        : selected.length === 0)
    )
      return;
    const controller = new AbortController();
    pending.current = controller;
    setSaving(true);
    setFailure(null);
    try {
      if (resume)
        await resumeLotProduction(
          lot.id,
          {
            version: data.lotVersion,
            styleVersion: data.styleVersion,
            quantity: lot.quantity,
            confirmed,
            reason: reason.trim(),
          },
          controller.signal,
        );
      else
        await confirmLotRemoval(
          lot.id,
          {
            version: data.lotVersion,
            resourceIds: selected,
            reason: reason.trim(),
          },
          controller.signal,
        );
      if (!controller.signal.aborted) onSaved();
    } catch (error) {
      if (!controller.signal.aborted) setFailure(lotsFailure(error));
    } finally {
      pending.current = null;
      if (!controller.signal.aborted) setSaving(false);
    }
  }
  const title = t(
    resume
      ? 'lots.administration.resume'
      : 'lots.administration.confirmRemoval',
  );
  return (
    <Dialog
      open
      fullWidth
      maxWidth="sm"
      onClose={saving ? undefined : onClose}
      aria-labelledby="lot-administration-title"
    >
      <DialogTitle id="lot-administration-title">
        {title} — {lot.lot_number}
      </DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 1 }}>
          {resume ? (
            <>
              <Typography>
                {t('lots.quantity')}:{' '}
                {formatQuantity(lot.quantity, lot.quantity_unit)}
              </Typography>
              <Typography variant="body2">
                {t('lots.administration.resumeHint')}
              </Typography>
              {data.routeChanged && (
                <Alert severity="warning">
                  {t('lots.administration.routeChanged')}
                </Alert>
              )}
              <Typography variant="subtitle2">
                {t('lots.administration.remainingRoute')}
              </Typography>
              <Table
                size="small"
                aria-label={t('lots.administration.remainingRoute')}
              >
                <TableHead>
                  <TableRow>
                    <TableCell>{t('lots.administration.station')}</TableCell>
                    <TableCell>{t('lots.administration.process')}</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {data.remainingRoute.map((step, index) => (
                    <TableRow key={index}>
                      <TableCell>{step.station_name}</TableCell>
                      <TableCell>{step.process_name}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <Paper variant="outlined" sx={{ p: 1.5 }}>
                <Typography variant="subtitle2">
                  {t('lots.administration.physicalLocation')}
                </Typography>
                <Typography>{data.recordedLocation.name}</Typography>
                <Typography variant="body2" color="text.secondary">
                  {t('lots.administration.locationHint')}
                </Typography>
              </Paper>
              <FormControlLabel
                control={
                  <Checkbox
                    checked={confirmed}
                    disabled={saving}
                    onChange={(event) => setConfirmed(event.target.checked)}
                  />
                }
                label={t('lots.administration.verified')}
              />
              {submitted && !confirmed && (
                <Alert severity="error">
                  {t('lots.administration.verificationRequired')}
                </Alert>
              )}
            </>
          ) : (
            <>
              <Alert severity="warning">
                {t('lots.administration.removalHint')}
              </Alert>
              {data.resources.map((resource) => (
                <FormControlLabel
                  key={resource.id}
                  label={`${codeLabel(resource.type)}: ${resource.name}`}
                  control={
                    <Checkbox
                      disabled={saving}
                      checked={selected.includes(resource.id)}
                      onChange={(event) =>
                        setSelected((previous) =>
                          event.target.checked
                            ? [...previous, resource.id]
                            : previous.filter((id) => id !== resource.id),
                        )
                      }
                    />
                  }
                />
              ))}
              {submitted && !selected.length && (
                <Alert severity="error">
                  {t('lots.administration.resourceRequired')}
                </Alert>
              )}
            </>
          )}
          <TextField
            label={t('lots.reason')}
            required
            fullWidth
            multiline
            minRows={2}
            disabled={saving}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            error={submitted && !reason.trim()}
            helperText={
              submitted && !reason.trim() ? t('lots.reasonRequired') : undefined
            }
            slotProps={{ htmlInput: { maxLength: 500 } }}
          />
          {failure && (
            <>
              <LotFailureAlert failure={failure} onReload={onSaved} />
              <Button variant="outlined" disabled={saving} onClick={onSaved}>
                {t('lots.trolley.reloadLot')}
              </Button>
            </>
          )}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button variant="outlined" disabled={saving} onClick={onClose}>
          {t('lots.close')}
        </Button>
        <Button
          variant="contained"
          disabled={
            saving ||
            (!!failure &&
              ['access', 'conflict', 'roleChanged', 'authentication'].includes(
                failure.kind,
              ))
          }
          onClick={() => void save()}
        >
          {saving ? t('lots.saving') : title}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
