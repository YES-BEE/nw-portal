import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Autocomplete,
  Box,
  CircularProgress,
  TextField,
  Typography,
} from '@mui/material';
import { useTranslation } from 'react-i18next';
import SearchOutlinedIcon from '@mui/icons-material/SearchOutlined';
import { findLots } from './lotsApi';
import type { LotLookupResult } from './journeyTypes';

type LotMatch = LotLookupResult & { lotId: string };
type Results = { query: string; items: LotMatch[]; failed: boolean };

export function LotQuickSearch() {
  const { t } = useTranslation('translation');
  const navigate = useNavigate();
  const [input, setInput] = useState('');
  const [results, setResults] = useState<Results | null>(null);
  const pending = useRef<AbortController | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const highlighted = useRef<LotMatch | null>(null);
  const query = input.trim();
  const items = results?.query === query ? results.items : [];
  const loading = !!query && results?.query !== query;
  const failed = results?.query === query && results.failed;

  const openLot = useCallback(
    (lot: LotMatch) => {
      pending.current?.abort();
      clearTimeout(timer.current);
      highlighted.current = null;
      setInput('');
      setResults(null);
      void navigate(`/lots/${encodeURIComponent(lot.lotId)}`);
    },
    [navigate],
  );

  const search = useCallback(
    async (text: string, submit: boolean) => {
      clearTimeout(timer.current);
      pending.current?.abort();
      const controller = new AbortController();
      pending.current = controller;
      try {
        const rows = await findLots(text, controller.signal);
        if (controller.signal.aborted) return;
        const matches = rows.filter(
          (row): row is LotMatch => row.resourceType === 'LOT' && !!row.lotId,
        );
        setResults({ query: text, items: matches, failed: false });
        if (submit) {
          const exact = matches.find(
            (lot) =>
              (lot.lotNumber || lot.code).toLowerCase() === text.toLowerCase(),
          );
          const match =
            exact ?? (matches.length === 1 ? matches[0] : undefined);
          if (match) openLot(match);
        }
      } catch {
        if (!controller.signal.aborted)
          setResults({ query: text, items: [], failed: true });
      }
    },
    [openLot],
  );

  useEffect(() => {
    if (query) timer.current = setTimeout(() => void search(query, false), 250);
    return () => {
      clearTimeout(timer.current);
      pending.current?.abort();
    };
  }, [input, query, search]);

  return (
    <Autocomplete
      size="small"
      forcePopupIcon={false}
      value={null}
      inputValue={input}
      options={items}
      loading={loading}
      loadingText={t('lots.quickSearch.loading')}
      noOptionsText={
        failed
          ? t('lots.quickSearch.failed')
          : query
            ? t('lots.quickSearch.empty')
            : t('lots.quickSearch.prompt')
      }
      filterOptions={(options) => options}
      getOptionLabel={(lot) => lot.lotNumber || lot.code}
      getOptionKey={(lot) => lot.lotId}
      onHighlightChange={(_, option) => {
        highlighted.current = option;
      }}
      onInputChange={(_, value, reason) => {
        if (reason === 'input' || reason === 'clear') {
          pending.current?.abort();
          clearTimeout(timer.current);
          highlighted.current = null;
          setResults(null);
          setInput(value);
        }
      }}
      onChange={(_, lot) => {
        if (lot) openLot(lot);
      }}
      onKeyDown={(event) => {
        if (
          event.key === 'Enter' &&
          !event.nativeEvent.isComposing &&
          !highlighted.current
        ) {
          event.defaultMuiPrevented = true;
          event.preventDefault();
          if (query) void search(query, true);
        }
      }}
      renderOption={({ key, ...props }, lot) => (
        <Box
          component="li"
          key={key}
          {...props}
          sx={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'flex-start !important',
          }}
        >
          <Typography variant="body2" sx={{ fontWeight: 600 }}>
            {lot.lotNumber || lot.code}
          </Typography>
          {lot.styleNumber && (
            <Typography variant="caption" color="text.secondary">
              {lot.styleNumber}
            </Typography>
          )}
        </Box>
      )}
      renderInput={(params) => (
        <TextField
          {...params}
          placeholder={t('lots.quickSearch.label')}
          slotProps={{
            ...params.slotProps,
            htmlInput: {
              ...params.slotProps.htmlInput,
              'aria-label': t('lots.quickSearch.label'),
              maxLength: 200,
            },
            input: {
              ...params.slotProps.input,
              startAdornment: (
                <SearchOutlinedIcon
                  sx={{ mr: 0.75, color: 'text.secondary', fontSize: 18 }}
                />
              ),
              endAdornment: (
                <>
                  {loading && <CircularProgress size={16} />}
                  {params.slotProps.input.endAdornment}
                </>
              ),
            },
          }}
        />
      )}
      sx={{
        width: { xs: 180, sm: 200 },
        maxWidth: 200,
        minWidth: 0,
        flexShrink: 1,
        '& .MuiOutlinedInput-root.MuiInputBase-sizeSmall': {
          height: 34,
          minHeight: 34,
          fontSize: 12,
          paddingLeft: 1,
          paddingTop: 0,
          paddingBottom: 0,
          bgcolor: 'background.paper',
          borderRadius: 1,
        },
      }}
    />
  );
}
