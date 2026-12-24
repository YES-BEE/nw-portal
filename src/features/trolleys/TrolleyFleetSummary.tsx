import { useEffect, useState } from 'react';
import { Box, CircularProgress, Paper, Stack, Typography } from '@mui/material';
import { useTranslation } from 'react-i18next';
import { getTrolleySummary } from './trolleyImportApi';
import type { TrolleySummary } from './trolleyImportApi';

export function TrolleyFleetSummary({ refresh }: { refresh: number }) {
  const { t } = useTranslation();
  const [state, setState] = useState<{
    refresh: number;
    data?: TrolleySummary;
    error?: string;
  } | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    void getTrolleySummary(controller.signal).then(
      (data) => {
        if (!controller.signal.aborted) setState({ refresh, data });
      },
      (error) => {
        if (!controller.signal.aborted)
          setState({
            refresh,
            error:
              error instanceof Error
                ? error.message
                : t('trolleys.imports.summaryError'),
          });
      },
    );
    return () => controller.abort();
  }, [refresh, t]);
  const current = state?.refresh === refresh ? state : null;
  return (
    <Box
      component="section"
      aria-label={t('trolleys.imports.fleet')}
      sx={{ mb: 3 }}
    >
      <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
        {t('trolleys.imports.fleetHint')}
      </Typography>
      {!current && (
        <CircularProgress size={22} aria-label={t('common.loading')} />
      )}
      {current?.error && (
        <Typography role="status" color="error">
          {t('trolleys.imports.summaryError')} {current.error}
        </Typography>
      )}
      {current?.data && (
        <Stack direction="row" sx={{ gap: 1, flexWrap: 'wrap' }}>
          {(
            [
              'total',
              'available',
              'occupied',
              'inactive',
              'tagged',
              'pendingUid',
            ] as const
          ).map((key) => (
            <Paper
              variant="outlined"
              key={key}
              sx={{ p: 1.25, flex: '1 1 130px' }}
            >
              <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>
                {t(`trolleys.imports.summary.${key}`)}
              </Typography>
              <Typography
                component="p"
                sx={{
                  fontSize: 20,
                  fontWeight: 700,
                  lineHeight: 1.25,
                  mt: 0.25,
                  fontVariantNumeric: 'tabular-nums',
                  color: '#091832',
                }}
              >
                {current.data?.[key]}
              </Typography>
            </Paper>
          ))}
        </Stack>
      )}
    </Box>
  );
}
