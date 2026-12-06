import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Box,
  Chip,
  CircularProgress,
  LinearProgress,
  Typography,
} from '@mui/material';
import MoveToInboxOutlinedIcon from '@mui/icons-material/MoveToInboxOutlined';
import SettingsOutlinedIcon from '@mui/icons-material/SettingsOutlined';
import OutboxOutlinedIcon from '@mui/icons-material/OutboxOutlined';
import ShoppingCartOutlinedIcon from '@mui/icons-material/ShoppingCartOutlined';
import WarehouseOutlinedIcon from '@mui/icons-material/WarehouseOutlined';
import LayersOutlinedIcon from '@mui/icons-material/LayersOutlined';
import ErrorOutlineIcon from '@mui/icons-material/ErrorOutlined';
import TaskAltOutlinedIcon from '@mui/icons-material/TaskAltOutlined';
import { usePagedList } from '../../api/usePagedList';
import type { ApiPage, ListQuery } from '../../api/collections';
import { dashboardFailure, getDisplayLots } from './dashboardApi';
import { DashboardFailureAlert } from './DashboardFailureAlert';
import type { DashboardLot, StatusCount } from './types';
import type { DisplayLotStatus } from './displayContract';

const lotsPerPage = 3;
const lanes = {
  incoming: {
    title: 'Incoming lots',
    Icon: MoveToInboxOutlinedIcon,
    statuses: [
      { value: 'DISPATCHED', label: 'In transit' },
      { value: 'READY', label: 'Ready to start' },
      { value: 'AT_STATION', label: 'Received' },
      { value: 'DRAFT', label: 'Draft' },
    ],
  },
  current: {
    title: 'Current progress',
    Icon: SettingsOutlinedIcon,
    statuses: [
      { value: 'IN_PROCESS', label: 'In process' },
      { value: 'AT_QC', label: 'At QC' },
      { value: 'IN_STORAGE', label: 'In storage' },
    ],
  },
  outgoing: {
    title: 'Ready & completed',
    Icon: OutboxOutlinedIcon,
    statuses: [
      { value: 'READY_FOR_DISPATCH', label: 'Ready to dispatch' },
      { value: 'COMPLETED', label: 'Completed' },
      { value: 'CANCELLED', label: 'Cancelled' },
    ],
  },
} as const;
type LaneKind = keyof typeof lanes;
type HealthChange = (lane: string, health: string) => void;
const statusColors: Record<string, string> = {
  DRAFT: '#40516e',
  READY: '#40516e',
  DISPATCHED: '#1559a6',
  AT_STATION: '#076a7b',
  IN_PROCESS: '#2355b7',
  IN_PROGRESS: '#2355b7',
  PAUSED: '#946000',
  BLOCKED: '#b32644',
  AT_QC: '#713ea8',
  IN_STORAGE: '#0a6870',
  READY_FOR_DISPATCH: '#087a60',
  COMPLETED: '#10753e',
  CANCELLED: '#a92d43',
};
export function TvLotLane({
  kind,
  rotationTick,
  refreshSeconds,
  counts,
  onHealthChange,
}: {
  kind: LaneKind;
  rotationTick: number;
  refreshSeconds: number;
  counts: StatusCount[] | null;
  onHealthChange: HealthChange;
}) {
  const lane = lanes[kind];
  const [rotationStatus, setStatus] = useState<DisplayLotStatus | null>(null);
  const status =
    rotationStatus ??
    lane.statuses.find((option) =>
      counts?.some((item) => item.status === option.value && item.count > 0),
    )?.value ??
    lane.statuses[0].value;
  // Choose an initial populated status once; later counts must not turn the page.
  if (rotationStatus === null && counts) setStatus(status);
  const { Icon } = lane;
  const count = counts
    ?.filter((item) =>
      lane.statuses.some((option) => option.value === item.status),
    )
    .reduce((total, item) => total + item.count, 0);
  const advanceStatus = useCallback(() => {
    const populated = lane.statuses.filter((option) =>
      counts?.some((item) => item.status === option.value && item.count > 0),
    );
    const options = populated.length ? populated : lane.statuses;
    const next =
      options[
        (options.findIndex((option) => option.value === status) + 1) %
          options.length
      ].value;
    if (next === status) return false;
    onHealthChange(kind, 'connecting');
    setStatus(next);
    return true;
  }, [counts, lane, status, kind, onHealthChange]);
  return (
    <Box
      component="section"
      aria-label={lane.title}
      className={`tv-lane tv-lane-${kind}`}
    >
      <Box className="tv-lane-heading">
        <Icon />
        <Typography component="h2">{lane.title}</Typography>
        {count !== undefined && (
          <Typography className="tv-lane-count">
            {count.toLocaleString()}
          </Typography>
        )}
      </Box>
      <Box
        className="tv-lane-counts"
        aria-label={`${lane.title} status counts`}
      >
        {lane.statuses.map((option) => (
          <Box key={option.value} className="tv-status-count">
            <Typography component="span">{option.label}</Typography>
            <Typography component="strong">
              {counts
                ? (
                    counts.find((item) => item.status === option.value)
                      ?.count ?? 0
                  ).toLocaleString()
                : '—'}
            </Typography>
          </Box>
        ))}
      </Box>
      <TvLotFeed
        key={status}
        status={status}
        kind={kind}
        rotationTick={rotationTick}
        refreshSeconds={refreshSeconds}
        onHealthChange={onHealthChange}
        onAdvanceStatus={advanceStatus}
      />
    </Box>
  );
}
function TvLotFeed({
  status,
  kind,
  rotationTick,
  refreshSeconds,
  onHealthChange,
  onAdvanceStatus,
}: {
  status: DisplayLotStatus;
  kind: LaneKind;
  rotationTick: number;
  refreshSeconds: number;
  onHealthChange: HealthChange;
  onAdvanceStatus: () => boolean;
}) {
  const load = useCallback(
    (query: ListQuery, signal?: AbortSignal) =>
      getDisplayLots({ ...query, status }, signal),
    [status],
  );
  const list = usePagedList(
    load,
    refreshSeconds * 1000,
    true,
    { page: 0, size: lotsPerPage, search: '' },
    false,
  );
  const latest = useRef({ list, onAdvanceStatus });
  useEffect(() => {
    latest.current = { list, onAdvanceStatus };
  }, [list, onAdvanceStatus]);
  const previousRotation = useRef(rotationTick);
  useEffect(() => {
    if (previousRotation.current === rotationTick) return;
    previousRotation.current = rotationTick;
    const current = latest.current.list;
    if (current.state.status !== 'ready' || current.state.error) return;
    const pages = Math.max(
      1,
      Math.ceil(current.state.data.totalElements / current.query.size),
    );
    if (current.query.page + 1 < pages) current.setPage(current.query.page + 1);
    else if (!latest.current.onAdvanceStatus() && current.query.page > 0)
      current.setPage(0);
  }, [rotationTick]);
  const error =
    list.state.status === 'error' || list.state.status === 'ready'
      ? list.state.error
      : undefined;
  useEffect(() => {
    onHealthChange(
      kind,
      error ? 'error' : list.state.status === 'loading' ? 'connecting' : 'live',
    );
  }, [list.state.status, error, kind, onHealthChange]);
  const [shownData, setShownData] = useState<ApiPage<DashboardLot> | null>(
    null,
  );
  const [animatedPage, setAnimatedPage] = useState<number | null>(null);
  if (list.state.status === 'ready' && list.state.data !== shownData) {
    if (rotationTick > 0 && shownData?.page !== list.state.data.page)
      setAnimatedPage(list.state.data.page);
    setShownData(list.state.data);
  }
  const data = list.state.status === 'ready' ? list.state.data : shownData;
  const pages = Math.max(
    1,
    Math.ceil((data?.totalElements ?? 0) / (data?.size ?? lotsPerPage)),
  );
  const start = data?.items.length ? data.page * data.size + 1 : 0;
  const pageCleared = !!data && data.page >= pages;
  return (
    <>
      {error && (
        <DashboardFailureAlert
          failure={dashboardFailure(error)}
          onRetry={list.reload}
        />
      )}
      <Box
        className={`tv-lane-cards${data && animatedPage === data.page ? ' tv-page-enter' : ''}`}
        key={data?.page ?? 'initial'}
        aria-busy={list.state.status === 'loading'}
      >
        {list.state.status === 'loading' && !data && (
          <Box className="tv-lane-empty">
            <CircularProgress
              size={30}
              aria-label={`Loading ${lanes[kind].title.toLowerCase()}`}
            />
          </Box>
        )}
        {data?.items.map((lot) => (
          <TvLotCard key={lot.id} lot={lot} />
        ))}
        {data?.items.length === 0 && (
          <Box className="tv-lane-empty">
            <LayersOutlinedIcon sx={{ fontSize: 38, opacity: 0.4 }} />
            <Typography>
              {pageCleared
                ? 'This page has cleared. Next page shortly.'
                : `No ${lanes[kind].statuses.find((option) => option.value === status)?.label.toLowerCase()} lots`}
            </Typography>
          </Box>
        )}
      </Box>
      <Box className="tv-lane-pagination">
        <Box className="tv-page-caption">
          <Typography>
            {
              lanes[kind].statuses.find((option) => option.value === status)
                ?.label
            }
          </Typography>
          <Typography>
            {pageCleared
              ? 'Next page shortly'
              : `Page ${(data?.page ?? 0) + 1} / ${pages}`}
          </Typography>
        </Box>
        <Typography>
          {data
            ? `Showing ${start}–${data.items.length ? data.page * data.size + data.items.length : 0} of ${data.totalElements}`
            : 'Waiting for data'}
        </Typography>
      </Box>
    </>
  );
}
function TvLotCard({ lot }: { lot: DashboardLot }) {
  const storage = lot.current_location_type === 'STORAGE';
  const LocationIcon = storage
    ? WarehouseOutlinedIcon
    : lot.current_location_type === 'TROLLEY'
      ? ShoppingCartOutlinedIcon
      : lot.status === 'COMPLETED'
        ? TaskAltOutlinedIcon
        : SettingsOutlinedIcon;
  const state = lot.status;
  const blocked = state === 'CANCELLED';
  const completed =
    lot.status === 'COMPLETED' || lot.status === 'READY_FOR_DISPATCH';
  const label = state.toLowerCase().replaceAll('_', ' ');
  const statusColor = statusColors[state] ?? '#40516e';
  const progressBand =
    lot.progress_percent < 25
      ? 'low'
      : lot.progress_percent < 50
        ? 'early'
        : lot.progress_percent < 75
          ? 'mid'
          : 'high';
  const progressColor = `var(--tv-progress-${progressBand})`;
  return (
    <Box
      component="article"
      className="tv-lot-card"
      aria-label={lot.lot_number}
    >
      <Box className="tv-lot-main">
        <Box className="tv-lot-icon">
          <ShoppingCartOutlinedIcon />
        </Box>
        <Box className="tv-lot-identity">
          <Typography component="h3" title={lot.lot_number}>
            {lot.lot_number}
          </Typography>
        </Box>
      </Box>
      <Box className="tv-lot-location">
        <LocationIcon fontSize="small" />
        <Typography title={lot.location_label || lot.current_station || ''}>
          {lot.location_label ||
            (lot.current_station
              ? `Station ${lot.current_station}`
              : 'Location unavailable')}
        </Typography>
      </Box>
      <Box className="tv-lot-bottom">
        <Chip
          className="tv-lot-status"
          size="medium"
          icon={
            blocked ? (
              <ErrorOutlineIcon />
            ) : completed ? (
              <TaskAltOutlinedIcon />
            ) : undefined
          }
          label={label}
          sx={{
            color: '#ffffff',
            bgcolor: statusColor,
            '& .MuiChip-icon': { color: '#ffffff' },
          }}
        />
        <Box className="tv-lot-progress" data-progress-band={progressBand}>
          <Box>
            <Typography>
              Route · {lot.completed_processes}/{lot.total_processes} steps
            </Typography>
            <LinearProgress
              variant="determinate"
              value={lot.progress_percent}
              aria-label={`Progress for ${lot.lot_number}`}
              sx={{
                bgcolor: '#dfe9f2',
                '& .MuiLinearProgress-bar': { bgcolor: progressColor },
              }}
            />
          </Box>
          <Typography className="tv-lot-percent" sx={{ color: progressColor }}>
            {lot.progress_percent.toLocaleString()}%
          </Typography>
        </Box>
      </Box>
    </Box>
  );
}
