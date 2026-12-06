import { useCallback, useState } from 'react';
import {
  Autocomplete,
  Button,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Stack,
  TextField,
  Typography,
  MenuItem,
} from '@mui/material';
import { useNavigate } from 'react-router-dom';
import { usePagedList } from '../../api/usePagedList';
import type { ApiPage, ListQuery } from '../../api/collections';
import type { StyleFilterOption } from '../../api/productionFilters';
import { dashboardFailure, getDashboardFilterOptions } from './dashboardApi';
import { DashboardFailureAlert } from './DashboardFailureAlert';
import type { StationWip } from './types';

export function TvLaunchDialog({
  stations,
  onClose,
  onLaunchFactory,
}: {
  stations: StationWip[];
  onClose: () => void;
  onLaunchFactory: () => void;
}) {
  const [viewType, setViewType] = useState('factory');
  const [station, setStation] = useState<StationWip | null>(null);
  const [style, setStyle] = useState<StyleFilterOption | null>(null);
  return (
    <Dialog
      open
      onClose={onClose}
      fullWidth
      maxWidth="xs"
      aria-labelledby="tv-launch-title"
    >
      <DialogTitle id="tv-launch-title" sx={{ px: 2, py: 1.5 }}>
        TV view
      </DialogTitle>
      <DialogContent sx={{ px: 2, pb: 1.5 }}>
        <Stack spacing={1.5} sx={{ pt: 0.5 }}>
          <TextField
            select
            fullWidth
            size="small"
            label="View type"
            value={viewType}
            onChange={(event) => {
              setViewType(event.target.value);
              setStation(null);
              setStyle(null);
            }}
          >
            <MenuItem value="factory">Factory overview</MenuItem>
            <MenuItem value="station">Station view</MenuItem>
          </TextField>
          <Typography variant="body2">
            {viewType === 'factory'
              ? 'Show production across all stations.'
              : 'Select a station and optionally a style.'}{' '}
            The display rotates automatically after launch.
          </Typography>
          {viewType === 'station' && (
            <>
              <Autocomplete
                size="small"
                options={stations}
                value={station}
                getOptionLabel={(option) => option.name || option.code}
                isOptionEqualToValue={(a, b) => a.id === b.id}
                onChange={(_, value) => {
                  setStation(value);
                  setStyle(null);
                }}
                renderInput={(params) => (
                  <TextField
                    {...params}
                    label="Station"
                    required
                    placeholder="Select a station"
                  />
                )}
              />
              {station && (
                <StationStylePicker
                  key={station.id}
                  stationId={station.id}
                  value={style}
                  onChange={setStyle}
                />
              )}
              {!stations.length && (
                <Typography>
                  No stations are available for this account.
                </Typography>
              )}
            </>
          )}
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 2, pb: 2 }}>
        <Button onClick={onClose}>Cancel</Button>
        {viewType === 'factory' ? (
          <Button variant="contained" onClick={onLaunchFactory}>
            Launch
          </Button>
        ) : (
          <StationLaunchButton stationId={station?.id} styleId={style?.id} />
        )}
      </DialogActions>
    </Dialog>
  );
}
function StationLaunchButton({
  stationId,
  styleId,
}: {
  stationId?: string;
  styleId?: string;
}) {
  const navigate = useNavigate();
  return (
    <Button
      variant="contained"
      disabled={!stationId}
      onClick={() => {
        if (stationId)
          navigate(
            `/dashboard/station-tv/${stationId}${styleId ? `?styleId=${encodeURIComponent(styleId)}` : ''}`,
          );
      }}
    >
      Launch
    </Button>
  );
}
function StationStylePicker({
  stationId,
  value,
  onChange,
}: {
  stationId: string;
  value: StyleFilterOption | null;
  onChange: (value: StyleFilterOption | null) => void;
}) {
  const size = Number(import.meta.env.VITE_FILTER_OPTIONS_PAGE_SIZE);
  const load = useCallback(
    (query: ListQuery, signal?: AbortSignal) =>
      getDashboardFilterOptions(
        'styles',
        { ...query, stationId, routeScope: 'ANY' },
        signal,
      ),
    [stationId],
  );
  const list = usePagedList(load, 0, false, {
    page: 0,
    size: Number.isInteger(size) && size >= 1 && size <= 100 ? size : 10,
    search: '',
  });
  const [loaded, setLoaded] = useState<{
    data: ApiPage<StyleFilterOption>;
    search: string;
    items: StyleFilterOption[];
  } | null>(null);
  const data = list.state.status === 'ready' ? list.state.data : null;
  if (data && data !== loaded?.data)
    setLoaded({
      data,
      search: list.query.search,
      items: [
        ...new Map(
          [
            ...(data.page > 0 && loaded?.search === list.query.search
              ? loaded.items
              : []),
            ...data.items,
          ].map((item) => [item.id, item]),
        ).values(),
      ],
    });
  const items = loaded?.search === list.query.search ? loaded.items : [];
  const failure =
    list.state.status === 'error' ? dashboardFailure(list.state.error) : null;
  return (
    <Stack spacing={1}>
      <Autocomplete
        size="small"
        options={items}
        value={value}
        getOptionLabel={(option) => option.style_number}
        filterOptions={(options) => options}
        isOptionEqualToValue={(a, b) => a.id === b.id}
        onChange={(_, option) => onChange(option)}
        loading={list.state.status === 'loading'}
        onInputChange={(_, input, reason) => {
          if (reason === 'input') list.setInput(input);
          else if (reason === 'clear') list.resetSearch();
        }}
        renderInput={(params) => (
          <TextField
            {...params}
            label="Style (optional)"
            placeholder="All styles"
            helperText="Leave empty to show all styles."
            slotProps={{
              ...params.slotProps,
              htmlInput: { ...params.slotProps.htmlInput, maxLength: 200 },
            }}
          />
        )}
      />
      {failure && (
        <DashboardFailureAlert failure={failure} onRetry={list.reload} />
      )}
      {data && (data.page + 1) * data.size < data.totalElements && (
        <Button onClick={() => list.setPage(data.page + 1)}>
          Load more styles
        </Button>
      )}
    </Stack>
  );
}
