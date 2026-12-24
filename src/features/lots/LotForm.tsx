import { LotAllocationCalculator } from './LotAllocationCalculator';
import { allocationPreview, emptyAllocation } from './lotAllocation';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Box,
  Button,
  MenuItem,
  Paper,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import { createLots, lotsFailure } from './lotsApi';
import { LotFailureAlert } from './LotFailureAlert';
import type { LotStyleOption, CreateLotsResponse, LotsFailure } from './types';
export function LotForm({
  styles,
  initialStyleId,
  onClose,
  onCreated,
  onReload,
}: {
  styles: LotStyleOption[];
  initialStyleId?: string;
  onClose: () => void;
  onCreated: (batch: CreateLotsResponse) => void;
  onReload: () => void;
}) {
  const { t } = useTranslation('translation');
  const [styleId, setStyleId] = useState(
    styles.some((style) => style.id === initialStyleId) ? initialStyleId! : '',
  );
  const [allocation, setAllocation] = useState(() =>
    emptyAllocation(
      styles.find((style) => style.id === initialStyleId)?.quantity_unit ?? '',
    ),
  );
  const preview = allocationPreview(allocation);
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState<LotsFailure | null>(null);
  const pending = useRef<AbortController | null>(null);
  const container = useRef<HTMLFormElement>(null);
  useEffect(() => {
    container.current?.scrollIntoView?.({ block: 'start', behavior: 'smooth' });
    return () => pending.current?.abort();
  }, []);
  async function save() {
    if (pending.current) return;
    setSubmitted(true);
    if (!styleId || !preview.valid || !preview.request) return;
    const controller = new AbortController();
    pending.current = controller;
    setSaving(true);
    setFailure(null);
    try {
      const lot = await createLots(
        styleId,
        {
          allocation: preview.request,
        },
        controller.signal,
      );
      if (!controller.signal.aborted) onCreated(lot);
    } catch (error: unknown) {
      if (!controller.signal.aborted) setFailure(lotsFailure(error));
    } finally {
      pending.current = null;
      if (!controller.signal.aborted) setSaving(false);
    }
  }
  return (
    <Paper
      component="form"
      ref={container}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
      variant="outlined"
      aria-labelledby="lot-form-title"
      aria-describedby="lot-form-description"
      sx={{ p: 3, borderRadius: 2, scrollMarginTop: 84 }}
    >
      <Typography
        component="h2"
        id="lot-form-title"
        sx={{ fontSize: 17, fontWeight: 600, mb: 1 }}
      >
        {t('lots.formTitle')}
      </Typography>
      <Typography
        id="lot-form-description"
        color="text.secondary"
        sx={{ mb: 2 }}
      >
        Allocate incoming quantity into lots. Lot numbers are assigned
        automatically; the allocation must match the incoming total.
      </Typography>
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' },
          gap: 2.5,
        }}
      >
        <TextField
          select
          required
          label={t('lots.style')}
          value={styleId}
          disabled={saving || !styles.length}
          error={submitted && !styleId}
          helperText={
            !styles.length
              ? t('lots.noStyles')
              : submitted && !styleId
                ? t('lots.styleRequired')
                : undefined
          }
          onChange={(event) => {
            setStyleId(event.target.value);
            setAllocation(
              emptyAllocation(
                styles.find((style) => style.id === event.target.value)
                  ?.quantity_unit ?? '',
              ),
            );
            setFailure(null);
          }}
        >
          <MenuItem value="">{t('lots.selectStyle')}</MenuItem>
          {styles.map((style) => (
            <MenuItem key={style.id} value={style.id}>
              {style.style_number}
            </MenuItem>
          ))}
        </TextField>
      </Box>
      <LotAllocationCalculator
        key={styleId}
        value={allocation}
        onChange={setAllocation}
        disabled={saving || !styleId}
        lockedUnit={
          !!styles.find((style) => style.id === styleId)?.quantity_unit
        }
      />
      {submitted && !preview.valid && (
        <Typography role="alert" color="error">
          Enter a valid allocation whose lot quantities equal the incoming
          total.
        </Typography>
      )}
      {failure && (
        <Box sx={{ mt: 2 }}>
          <LotFailureAlert failure={failure} onReload={onReload} />
        </Box>
      )}
      <Stack
        direction="row"
        spacing={1.5}
        sx={{ justifyContent: 'flex-end', mt: 3 }}
      >
        <Button variant="outlined" disabled={saving} onClick={onClose}>
          {t('access.cancel')}
        </Button>
        <Button
          type="submit"
          variant="contained"
          disabled={
            saving ||
            !styles.length ||
            failure?.action === 'signIn' ||
            failure?.action === 'reload' ||
            failure?.kind === 'access'
          }
        >
          {t(saving ? 'lots.saving' : 'lots.create')}
        </Button>
      </Stack>
    </Paper>
  );
}
