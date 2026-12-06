import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Box, Button, Dialog, Typography } from '@mui/material';
import FullscreenOutlinedIcon from '@mui/icons-material/FullscreenOutlined';
import Inventory2OutlinedIcon from '@mui/icons-material/Inventory2Outlined';
import PendingActionsOutlinedIcon from '@mui/icons-material/PendingActionsOutlined';
import TaskAltOutlinedIcon from '@mui/icons-material/TaskAltOutlined';
import LocalShippingOutlinedIcon from '@mui/icons-material/LocalShippingOutlined';
import WarehouseOutlinedIcon from '@mui/icons-material/WarehouseOutlined';
import ShoppingCartOutlinedIcon from '@mui/icons-material/ShoppingCartOutlined';
import CalendarTodayOutlinedIcon from '@mui/icons-material/CalendarTodayOutlined';
import SyncOutlinedIcon from '@mui/icons-material/SyncOutlined';
import { useTranslation } from 'react-i18next';
import logo from '../../assets/logo.png';
import { formatDateTime } from '../../utils/formatDateTime';
import { dashboardFailure, getFactoryDisplay } from './dashboardApi';
import { DashboardFailureAlert } from './DashboardFailureAlert';
import { TvLotLane } from './TvLotLane';
import type { DashboardFailure, DashboardSummary } from './types';
import './factory-tv.css';

export function FactoryTvView({ onExit }: { onExit: () => void }) {
  const { t } = useTranslation('translation');
  const root = useRef<HTMLDivElement>(null);
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [summaryError, setSummaryError] = useState<DashboardFailure | null>(
    null,
  );
  const [attempt, setAttempt] = useState(0);
  const [fullscreenError, setFullscreenError] = useState(false);
  const [rotationSeconds, setRotationSeconds] = useState(0);
  const rotationTick = Math.floor(rotationSeconds / 15);
  const nextPageSeconds = 15 - (rotationSeconds % 15);
  useEffect(() => {
    const timer = setInterval(
      () => setRotationSeconds((value) => value + 1),
      1000,
    );
    return () => clearInterval(timer);
  }, []);
  const [health, setHealth] = useState<Record<string, string>>({
    incoming: 'connecting',
    current: 'connecting',
    outgoing: 'connecting',
  });
  const refreshSeconds = summary?.refreshIntervalSeconds ?? 5;
  const onHealthChange = useCallback((lane: string, value: string) => {
    setHealth((current) =>
      current[lane] === value ? current : { ...current, [lane]: value },
    );
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    let pending = false;
    async function poll() {
      if (pending || controller.signal.aborted) return;
      pending = true;
      try {
        const result = await getFactoryDisplay(controller.signal);
        if (!controller.signal.aborted) {
          setSummary(result);
          setSummaryError(null);
        }
      } catch (error) {
        if (!controller.signal.aborted)
          setSummaryError(dashboardFailure(error));
      } finally {
        pending = false;
      }
    }
    void poll();
    const timer = setInterval(() => void poll(), refreshSeconds * 1000);
    return () => {
      controller.abort();
      clearInterval(timer);
    };
  }, [attempt, refreshSeconds]);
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
  const stale =
    !!summaryError || Object.values(health).some((state) => state === 'error');
  const live =
    !!summary && Object.values(health).every((state) => state === 'live');
  const metrics = [
    {
      label: 'Total lots',
      value: summary?.metrics.totalLots,
      Icon: Inventory2OutlinedIcon,
    },
    {
      label: 'Open lots',
      value: summary?.metrics.openLots,
      Icon: PendingActionsOutlinedIcon,
    },
    {
      label: 'Completed',
      value: summary?.metrics.completedLots,
      Icon: TaskAltOutlinedIcon,
    },
    {
      label: 'In transit',
      value: summary?.metrics.inTransitLots,
      Icon: LocalShippingOutlinedIcon,
    },
    {
      label: 'Stored lots',
      value: summary?.metrics.storedLots,
      Icon: WarehouseOutlinedIcon,
    },
    {
      label: 'Available trolleys',
      value: summary?.metrics.availableTrolleys,
      Icon: ShoppingCartOutlinedIcon,
    },
  ];
  return (
    <Dialog
      fullScreen
      open
      onClose={() => void exit()}
      aria-labelledby="factory-tv-title"
      slotProps={{ paper: { ref: root, className: 'factory-tv' } }}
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
            <Typography component="h1" id="factory-tv-title">
              Factory production
            </Typography>
            <Box className="tv-header-details">
              <Typography>Production overview · All stations</Typography>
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
              {summary
                ? formatDateTime(summary.snapshotAt, {
                    seconds: false,
                    timeZone: summary.productionTrend.timezone,
                  })
                : 'Connecting to factory display...'}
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
        {summaryError && (
          <DashboardFailureAlert
            failure={summaryError}
            onRetry={() => setAttempt((value) => value + 1)}
          />
        )}
        {stale && (
          <Alert severity="warning">
            Showing the last received data where available. Reconnecting
            automatically.
          </Alert>
        )}
        <Box
          component="section"
          aria-label="Factory metrics"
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
        <Box className="tv-board">
          <TvLotLane
            kind="incoming"
            rotationTick={rotationTick}
            refreshSeconds={refreshSeconds}
            counts={summary?.lots ?? null}
            onHealthChange={onHealthChange}
          />
          <TvLotLane
            kind="current"
            rotationTick={rotationTick}
            refreshSeconds={refreshSeconds}
            counts={summary?.lots ?? null}
            onHealthChange={onHealthChange}
          />
          <TvLotLane
            kind="outgoing"
            rotationTick={rotationTick}
            refreshSeconds={refreshSeconds}
            counts={summary?.lots ?? null}
            onHealthChange={onHealthChange}
          />
        </Box>
      </Box>
    </Dialog>
  );
}
