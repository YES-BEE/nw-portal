import { useEffect, useRef, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Dialog,
  LinearProgress,
  Typography,
} from '@mui/material';
import FullscreenOutlinedIcon from '@mui/icons-material/FullscreenOutlined';
import Inventory2OutlinedIcon from '@mui/icons-material/Inventory2Outlined';
import TaskAltOutlinedIcon from '@mui/icons-material/TaskAltOutlined';
import SkipNextOutlinedIcon from '@mui/icons-material/SkipNextOutlined';
import PendingActionsOutlinedIcon from '@mui/icons-material/PendingActionsOutlined';
import SettingsOutlinedIcon from '@mui/icons-material/SettingsOutlined';
import WarningAmberOutlinedIcon from '@mui/icons-material/WarningAmberOutlined';
import MoveToInboxOutlinedIcon from '@mui/icons-material/MoveToInboxOutlined';
import OutboxOutlinedIcon from '@mui/icons-material/OutboxOutlined';
import ShoppingCartOutlinedIcon from '@mui/icons-material/ShoppingCartOutlined';
import WarehouseOutlinedIcon from '@mui/icons-material/WarehouseOutlined';
import CalendarTodayOutlinedIcon from '@mui/icons-material/CalendarTodayOutlined';
import SyncOutlinedIcon from '@mui/icons-material/SyncOutlined';
import AccessTimeOutlinedIcon from '@mui/icons-material/AccessTimeOutlined';
import { useTranslation } from 'react-i18next';
import logo from '../../assets/logo.png';
import { usePageMetadata } from '../../app/usePageMetadata';
import { formatDateTime } from '../../utils/formatDateTime';
import type { ApiPage } from '../../api/collections';
import { DashboardFailureAlert } from './DashboardFailureAlert';
import {
  stationQueues,
  type StationDisplayLot,
  type StationQueue,
  type StationWorkStatus,
} from './stationDisplayTypes';
import { useStationDisplay, stationLotsPerPage } from './useStationDisplay';
import { useTvRotation } from './useTvRotation';
import { TvCardLine } from './TvCardLine';
import { TvCardDetails, type TvDetailField } from './TvCardDetails';
import './factory-tv.css';

const lanes = {
  INCOMING: { title: 'Incoming lots', Icon: MoveToInboxOutlinedIcon },
  CURRENT: { title: 'Current work', Icon: SettingsOutlinedIcon },
  READY_TO_DISPATCH: { title: 'Ready to dispatch', Icon: OutboxOutlinedIcon },
};
const workColors: Record<StationWorkStatus, string> = {
  IN_TRANSIT: '#1559a6',
  WAITING: '#40516e',
  IN_PROGRESS: '#2355b7',
  PAUSED: '#946000',
  BLOCKED: '#b32644',
  STORED: '#0a6870',
  READY_TO_DISPATCH: '#087a60',
};
function stationDuration(seconds: number) {
  if (seconds < 60) return `${seconds}s`;
  if (seconds < 3600)
    return `${Math.floor(seconds / 60)}m${seconds % 60 ? ` ${seconds % 60}s` : ''}`;
  return `${Math.floor(seconds / 3600)}h${Math.floor((seconds % 3600) / 60) ? ` ${Math.floor((seconds % 3600) / 60)}m` : ''}`;
}
function snapshotLabel(value: string) {
  return `${value.slice(8, 10)}/${value.slice(5, 7)}/${value.slice(0, 4)}, ${value.slice(11, 16)} ${value.endsWith('Z') ? 'UTC' : `UTC${value.slice(-6)}`}`;
}
export function StationTvView({
  stationId,
  styleId,
  onExit,
}: {
  stationId: string;
  styleId?: string;
  onExit: () => void;
}) {
  const { t } = useTranslation('translation');
  const root = useRef<HTMLDivElement>(null);
  const display = useStationDisplay(stationId, styleId);
  const { rotationTick, nextPageSeconds } = useTvRotation(display.advance);
  const [fullscreenError, setFullscreenError] = useState(false);
  useEffect(() => {
    const element = root.current;
    return () => {
      if (
        document.fullscreenElement &&
        element?.contains(document.fullscreenElement)
      )
        void document.exitFullscreen().catch(() => {});
    };
  }, []);
  async function exit() {
    if (document.fullscreenElement === root.current)
      await document.exitFullscreen().catch(() => {});
    onExit();
  }
  const overview = display.overview;
  usePageMetadata(
    overview
      ? `${overview.station.name || overview.station.code} - Station TV`
      : 'Station TV',
    'Live station production quantities and work queues.',
  );
  const failures = Object.values(display.failures);
  const stale = failures.length > 0;
  const live =
    !!overview &&
    stationQueues.every((queue) => !!display.queues[queue]) &&
    !stale;
  const metrics = [
    {
      label: 'Target quantity',
      value: overview?.summary.targetQuantity,
      Icon: Inventory2OutlinedIcon,
    },
    {
      label: 'Completed quantity',
      value: overview?.summary.completedQuantity,
      Icon: TaskAltOutlinedIcon,
    },
    {
      label: 'Skipped quantity',
      value: overview?.summary.skippedQuantity,
      Icon: SkipNextOutlinedIcon,
    },
    {
      label: 'Pending quantity',
      value: overview?.summary.pendingQuantity,
      Icon: PendingActionsOutlinedIcon,
    },
    {
      label: 'In process lots',
      value: overview?.summary.inProcessLotCount,
      Icon: SettingsOutlinedIcon,
    },
    {
      label: 'Delayed lots',
      value: overview?.summary.delayedLotCount,
      Icon: WarningAmberOutlinedIcon,
    },
  ];
  return (
    <Dialog
      fullScreen
      open
      onClose={() => void exit()}
      aria-labelledby="station-tv-title"
      slotProps={{ paper: { ref: root, className: 'factory-tv station-tv' } }}
    >
      <Box className="tv-screen">
        <Box component="header" className="tv-header">
          <Box
            component="img"
            className="tv-logo"
            src={logo}
            alt={t('common.logoAlt')}
          />
          <Box className="tv-header-title">
            <Typography component="h1" id="station-tv-title">
              {overview
                ? overview.station.name || overview.station.code
                : 'Station production'}
            </Typography>
            <Box className="tv-header-details">
              <Typography>
                {overview?.scope.label ?? 'Connecting to station display...'}
              </Typography>
              <Box className="tv-rotation">
                <SyncOutlinedIcon />
                <Typography>Next page in: {nextPageSeconds} sec</Typography>
                <Box className="tv-countdown" aria-hidden="true">
                  <Box key={rotationTick} />
                </Box>
              </Box>
            </Box>
          </Box>
          <Box
            className={`tv-live ${stale ? 'is-stale' : live ? 'is-live' : ''}`}
            role="status"
          >
            <Box component="span" />
            {stale ? 'Updates interrupted' : live ? 'Live' : 'Connecting'}
          </Box>
          <Box className="tv-snapshot">
            <CalendarTodayOutlinedIcon />
            <Typography>
              {overview
                ? display.timezone
                  ? formatDateTime(overview.snapshotAt, {
                      seconds: false,
                      timeZone: display.timezone,
                    })
                  : snapshotLabel(overview.snapshotAt)
                : 'Waiting for station data'}
            </Typography>
          </Box>
          <Button
            className="tv-header-button"
            startIcon={<FullscreenOutlinedIcon />}
            onClick={async () => {
              try {
                if (!root.current?.requestFullscreen) throw new Error();
                await root.current.requestFullscreen();
                setFullscreenError(false);
              } catch {
                setFullscreenError(true);
              }
            }}
          >
            Fullscreen
          </Button>
          <Button
            className="tv-exit"
            variant="outlined"
            onClick={() => void exit()}
          >
            Exit TV view
          </Button>
        </Box>
        {fullscreenError && (
          <Alert severity="info" onClose={() => setFullscreenError(false)}>
            Fullscreen is unavailable. TV view remains active.
          </Alert>
        )}
        {failures[0] && (
          <DashboardFailureAlert
            failure={failures[0]}
            onRetry={display.retry}
          />
        )}
        {stale && overview && (
          <Alert severity="warning">
            Showing the last received data where available. Reconnecting
            automatically.
          </Alert>
        )}
        <Box
          component="section"
          aria-label="Station metrics"
          className="tv-metrics"
        >
          {metrics.map(({ label, value, Icon }) => (
            <Box key={label} className="tv-metric">
              <Icon sx={{ color: '#00102d' }} />
              <Box>
                <Typography className="tv-metric-label">{label}</Typography>
                <Typography className="tv-metric-value">
                  {value?.toLocaleString() ?? '—'}
                </Typography>
              </Box>
            </Box>
          ))}
        </Box>
        {!!overview?.summary.unknownQuantityLotCount && (
          <Typography className="station-tv-note">
            {overview.summary.unknownQuantityLotCount.toLocaleString()}{' '}
            {overview.summary.unknownQuantityLotCount === 1
              ? 'lot has'
              : 'lots have'}{' '}
            no quantity; totals include known quantities only.
          </Typography>
        )}
        {!!overview?.alerts.delayedLotCount && (
          <Box className="station-tv-attention" role="note">
            <WarningAmberOutlinedIcon />
            <Typography>
              Attention: {overview.alerts.delayedLotCount.toLocaleString()}{' '}
              delayed lots at this station.
              {overview.alerts.delayedLots[0] &&
                ` Largest delay: ${overview.alerts.delayedLots[0].lotNumber}, +${stationDuration(overview.alerts.delayedLots[0].delaySeconds)}.`}
            </Typography>
          </Box>
        )}
        <Box className="tv-board">
          {stationQueues.map((queue) => (
            <StationLotLane
              key={queue}
              queue={queue}
              data={display.queues[queue]}
              rotationTick={rotationTick}
            />
          ))}
        </Box>
      </Box>
    </Dialog>
  );
}
function StationLotLane({
  queue,
  data,
  rotationTick,
}: {
  queue: StationQueue;
  data?: ApiPage<StationDisplayLot>;
  rotationTick: number;
}) {
  const { Icon, title } = lanes[queue];
  const [presented, setPresented] = useState<
    ApiPage<StationDisplayLot> | undefined
  >(undefined);
  const [animatedPage, setAnimatedPage] = useState<number | null>(null);
  if (data && data !== presented) {
    if (rotationTick > 0 && data.page !== presented?.page)
      setAnimatedPage(data.page);
    setPresented(data);
  }
  const pages = Math.max(
    1,
    Math.ceil((data?.totalElements ?? 0) / stationLotsPerPage),
  );
  return (
    <Box component="section" className="tv-lane" aria-label={title}>
      <Box className="tv-lane-heading">
        <Icon />
        <Typography component="h2">{title}</Typography>
        <Typography className="tv-lane-count">
          {data?.totalElements.toLocaleString() ?? '—'}
        </Typography>
      </Box>
      <Box
        key={data?.page ?? 'initial'}
        className={`tv-lane-cards${data && animatedPage === data.page ? ' tv-page-enter' : ''}`}
      >
        {!data && (
          <Box className="tv-lane-empty">
            <CircularProgress aria-label={`Loading ${title.toLowerCase()}`} />
          </Box>
        )}
        {data?.items.map((lot) => (
          <StationLotCard key={lot.visitId} lot={lot} />
        ))}
        {data?.items.length === 0 && (
          <Box className="tv-lane-empty">
            <Typography>
              {data.totalElements
                ? 'This page has cleared. Next page shortly.'
                : `No ${title.toLowerCase()}`}
            </Typography>
          </Box>
        )}
      </Box>
      <Box className="tv-lane-pagination">
        <Box className="tv-page-caption">
          <Typography>
            {data && data.page >= pages
              ? 'Next page shortly'
              : `Page ${(data?.page ?? 0) + 1} / ${pages}`}
          </Typography>
        </Box>
        <Typography>
          {data
            ? `Showing ${data.items.length ? data.page * data.size + 1 : 0}–${data.items.length ? data.page * data.size + data.items.length : 0} of ${data.totalElements}`
            : 'Waiting for data'}
        </Typography>
      </Box>
    </Box>
  );
}
function StationLotCard({ lot }: { lot: StationDisplayLot }) {
  const { timing } = lot;
  const percent = timing.elapsedPlannedPercent;
  const color =
    (timing.delaySeconds ?? 0) > 0
      ? '#b32644'
      : percent !== null && percent >= 90
        ? '#946000'
        : '#087a60';
  const LocationIcon =
    lot.location.type === 'STORAGE'
      ? WarehouseOutlinedIcon
      : lot.location.type === 'TROLLEY'
        ? ShoppingCartOutlinedIcon
        : SettingsOutlinedIcon;
  const details: TvDetailField[] = [];
  if (lot.process) details.push({ label: 'Process', value: lot.process.name });
  if (lot.activeMachines.length)
    details.push({
      label: 'Machines',
      value: lot.activeMachines.map((machine) => machine.name).join(', '),
    });
  if (timing.activeElapsedSeconds !== null)
    details.push({
      label: 'Active time',
      value: stationDuration(timing.activeElapsedSeconds),
    });
  if (timing.plannedDurationSeconds !== null)
    details.push({
      label: 'Planned time',
      value: stationDuration(timing.plannedDurationSeconds),
    });
  if ((timing.delaySeconds ?? 0) > 0)
    details.push({
      label: 'Delay',
      value: `+${stationDuration(timing.delaySeconds!)}`,
      alert: true,
    });
  if (lot.queue === 'INCOMING' && lot.previousStation)
    details.push({
      label: 'From',
      value: lot.previousStation.name || lot.previousStation.code,
    });
  if (lot.queue === 'INCOMING' && lot.etaAt)
    details.push({ label: 'ETA', value: snapshotLabel(lot.etaAt) });
  if (lot.queue === 'READY_TO_DISPATCH') {
    details.push({
      label: 'Station work',
      value: lot.stationOutcome.toLowerCase(),
    });
    if (lot.nextStation)
      details.push({
        label: 'Next station',
        value: lot.nextStation.name || lot.nextStation.code,
      });
  }
  return (
    <Box
      component="article"
      aria-label={lot.lotNumber}
      className="tv-lot-card station-lot-card"
    >
      <Box className="tv-lot-main">
        <Box className="tv-lot-icon">
          <ShoppingCartOutlinedIcon />
        </Box>
        <Box className="tv-lot-identity">
          <TvCardLine component="h3" text={lot.lotNumber} />
        </Box>
      </Box>
      <Box className="tv-lot-location">
        <LocationIcon />
        <TvCardLine
          text={
            lot.location.name || lot.location.code || 'Location unavailable'
          }
        />
      </Box>
      <Box
        className={`tv-lot-bottom station-card-actions${timing.waitingSeconds !== null ? ' has-waiting' : ''}`}
      >
        <Chip
          className="tv-lot-status"
          size="medium"
          label={lot.workStatus.toLowerCase().replaceAll('_', ' ')}
          sx={{ color: '#fff', bgcolor: workColors[lot.workStatus] }}
        />
        {percent !== null ? (
          <Box className="tv-lot-progress">
            <Box>
              <LinearProgress
                variant="determinate"
                value={Math.min(100, percent)}
                aria-label={`Elapsed time versus plan for ${lot.lotNumber}`}
                sx={{
                  bgcolor: '#dfe9f2',
                  '& .MuiLinearProgress-bar': { bgcolor: color },
                }}
              />
            </Box>
            <Typography className="tv-lot-percent" sx={{ color }}>
              {percent.toLocaleString()}%
            </Typography>
          </Box>
        ) : null}
        {timing.waitingSeconds !== null && (
          <Box
            className="station-waiting-time"
            role="group"
            aria-label="Waiting time"
          >
            <AccessTimeOutlinedIcon />
            <Typography component="span">Waiting</Typography>
            <Typography component="span" className="station-waiting-value">
              {stationDuration(timing.waitingSeconds)}
            </Typography>
          </Box>
        )}
      </Box>
      {details.length > 0 && <TvCardDetails fields={details} />}
    </Box>
  );
}
