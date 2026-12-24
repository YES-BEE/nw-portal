import { useEffect, useState } from 'react';
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  IconButton,
  Tooltip,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TablePagination,
  TableRow,
  TextField,
  Typography,
} from '@mui/material';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import RefreshOutlinedIcon from '@mui/icons-material/RefreshOutlined';
import { Link as RouterLink } from 'react-router-dom';
import { getLotJourney } from './lotsApi';
import type { JourneyEvent, LotJourney } from './journeyTypes';
import { durationLabel, eventLabel } from './journeyTypes';
import { formatQuantity } from './lotAllocation';
import { formatDateTime } from '../../utils/formatDateTime';
import {
  codeLabel,
  locationDisplayLabel,
  quantityUnitLabel,
} from './lotDetailLabels';
import { useLotLabels } from './lotDisplay';

function timeCategoryLabel(category: string) {
  return codeLabel(category === 'TRANSIT' ? 'transit time' : category);
}

function EventTable({ events }: { events: JourneyEvent[] }) {
  return (
    <TableContainer>
      <Table size="small" aria-label="Recorded journey events">
        <TableHead>
          <TableRow>
            {[
              'Date and time',
              'Event',
              'User',
              'From → To',
              'Resource',
              'Since previous event',
            ].map((label) => (
              <TableCell key={label}>{label}</TableCell>
            ))}
          </TableRow>
        </TableHead>
        <TableBody>
          {events.map((event, index) => (
            <TableRow key={event.id}>
              <TableCell sx={{ whiteSpace: 'nowrap' }}>
                {formatDateTime(event.occurredAt)}
              </TableCell>
              <TableCell sx={{ minWidth: 180 }}>
                {eventLabel(event.type)}
                {event.process && (
                  <Typography variant="caption" sx={{ display: 'block' }}>
                    {event.process}
                  </Typography>
                )}
                {event.reason && (
                  <Typography variant="caption" sx={{ display: 'block' }}>
                    {event.reason}
                  </Typography>
                )}
                {event.type === 'QUANTITY_CHANGED' && (
                  <Typography variant="caption" sx={{ display: 'block' }}>
                    {String(event.detail.before ?? 'Not recorded')} →{' '}
                    {String(event.detail.after ?? 'Not recorded')}{' '}
                    {quantityUnitLabel(event.detail.unit)}
                  </Typography>
                )}
              </TableCell>
              <TableCell>{event.actor}</TableCell>
              <TableCell>
                {!event.fromLocation && !event.toLocation ? (
                  '-'
                ) : (
                  <>
                    {locationDisplayLabel(event.fromLocation) ?? 'Not recorded'}{' '}
                    → {locationDisplayLabel(event.toLocation) ?? 'Not recorded'}
                  </>
                )}
              </TableCell>
              <TableCell>{event.resource ?? 'Not recorded'}</TableCell>
              <TableCell>
                {index
                  ? durationLabel(
                      (Date.parse(event.occurredAt) -
                        Date.parse(events[index - 1].occurredAt)) /
                        1000,
                    )
                  : '—'}
              </TableCell>
            </TableRow>
          ))}
          {!events.length && (
            <TableRow>
              <TableCell colSpan={6}>No recorded events.</TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
    </TableContainer>
  );
}
export function LotJourneyPanel({ lotId }: { lotId: string }) {
  const labels = useLotLabels();
  const [data, setData] = useState<LotJourney | null>(null),
    [failed, setFailed] = useState(false),
    [attempt, setAttempt] = useState(0),
    [expanded, setExpanded] = useState<string | false>(false),
    [search, setSearch] = useState(''),
    [page, setPage] = useState(0),
    [size, setSize] = useState(10),
    [tick, setTick] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    getLotJourney(lotId, controller.signal).then(
      (value) => {
        if (!controller.signal.aborted) {
          setData(value);
          setFailed(false);
          setTick(0);
        }
      },
      () => {
        if (!controller.signal.aborted) setFailed(true);
      },
    );
    return () => controller.abort();
  }, [lotId, attempt]);
  const running =
    data?.timing.intervals.some((interval) => interval.running) ?? false;
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => setTick((value) => value + 1), 1000);
    return () => clearInterval(timer);
  }, [running, data]);
  if (failed)
    return (
      <Alert
        severity="error"
        action={
          <Button
            onClick={() => {
              setFailed(false);
              setAttempt((value) => value + 1);
            }}
          >
            Retry
          </Button>
        }
      >
        Could not load lot journey.
      </Alert>
    );
  if (!data)
    return <CircularProgress size={24} aria-label="Loading lot journey" />;
  const summary = data.summary;
  const filtered = data.events.filter((event) =>
    [
      event.type,
      eventLabel(event.type),
      event.actor,
      event.station,
      event.process,
      event.resource,
      event.reason,
    ].some((value) =>
      value?.toLowerCase().includes(search.trim().toLowerCase()),
    ),
  );
  const general = data.events.filter((event) => !event.visitId);
  const categories = { ...data.timing.categories };
  const open = data.timing.intervals.find((interval) => interval.running);
  if (open) categories[open.category] = (categories[open.category] ?? 0) + tick;
  return (
    <Stack spacing={3} sx={{ mb: 3 }}>
      <Paper component="section" variant="outlined" sx={{ p: 3 }}>
        <Stack
          direction="row"
          sx={{ justifyContent: 'space-between', alignItems: 'center' }}
        >
          <Typography component="h2" variant="h6">
            Lot journey
          </Typography>
          <Tooltip title="Refresh journey">
            <IconButton
              aria-label="Refresh journey"
              size="small"
              color="primary"
              onClick={() => setAttempt((value) => value + 1)}
            >
              <RefreshOutlinedIcon fontSize="small" />
            </IconButton>
          </Tooltip>
        </Stack>
        <Box
          component="dl"
          sx={{
            display: 'grid',
            gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' },
            gap: 2,
          }}
        >
          {[
            ['Group', summary.group_reference ?? 'Not recorded'],
            ['Recipe revision', String(summary.revision)],
            [
              'Original quantity',
              formatQuantity(summary.original_quantity, summary.quantity_unit),
            ],
            [
              'Current quantity',
              formatQuantity(summary.quantity, summary.quantity_unit),
            ],
            [
              'Confirmed physical location',
              locationDisplayLabel(summary.confirmed_location),
            ],
            ['Intended destination', summary.destination ?? 'None recorded'],
            ['Current process', summary.currentProcessName ?? 'Not recorded'],
            ['Next process', summary.nextProcessName ?? 'None recorded'],
            ['Current machine', summary.currentMachineName ?? 'None recorded'],
            [
              'Recorded elapsed time',
              durationLabel(
                data.timing.recordedElapsedSeconds + (running ? tick : 0),
              ),
            ],
          ].map(([label, value]) => (
            <Box key={label}>
              <Typography
                component="dt"
                variant="caption"
                color="text.secondary"
              >
                {label}
              </Typography>
              <Typography component="dd" sx={{ m: 0, fontWeight: 600 }}>
                {value}
              </Typography>
            </Box>
          ))}
        </Box>
        {summary.location_note && (
          <Alert severity="info">{summary.location_note}</Alert>
        )}
      </Paper>
      <Paper component="section" variant="outlined" sx={{ p: 3 }}>
        <Typography component="h2" variant="h6" sx={{ mb: 2 }}>
          Planned route
        </Typography>
        <Typography variant="body2" sx={{ mb: 2 }}>
          Station 0 preparation is shown in the journey, not as a recipe step.
          Repeated visits and process occurrences stay separate.
        </Typography>
        <TableContainer>
          <Table size="small" aria-label="Lot planned route">
            <TableHead>
              <TableRow>
                {['Visit', 'Station', 'Process', 'State'].map((value) => (
                  <TableCell key={value}>{value}</TableCell>
                ))}
              </TableRow>
            </TableHead>
            <TableBody>
              {data.route.map((step) => (
                <TableRow key={step.id}>
                  <TableCell>{step.visit_sequence}</TableCell>
                  <TableCell>{step.station_name}</TableCell>
                  <TableCell>
                    {step.process_sequence}. {step.process_name}{' '}
                    {step.quality && <Chip size="small" label="QC" />}
                  </TableCell>
                  <TableCell>
                    <Chip
                      size="small"
                      variant="outlined"
                      label={codeLabel(step.status)}
                    />
                  </TableCell>
                </TableRow>
              ))}
              {data.removedSteps.map((step, index) => (
                <TableRow
                  key={`removed-${index}`}
                  sx={{ color: 'text.secondary' }}
                >
                  <TableCell sx={{ textDecoration: 'line-through' }}>
                    {String(step.route_sequence ?? '')}
                  </TableCell>
                  <TableCell sx={{ textDecoration: 'line-through' }}>
                    {String(step.station_name ?? 'Historical station')}
                  </TableCell>
                  <TableCell sx={{ textDecoration: 'line-through' }}>
                    {String(
                      step.process_name ??
                        step.process_id ??
                        'Historical process',
                    )}
                  </TableCell>
                  <TableCell>
                    Removed in revision {String(step.removed_in_revision)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      </Paper>
      <Paper component="section" variant="outlined" sx={{ p: 3 }}>
        <Typography component="h2" variant="h6" sx={{ mb: 2 }}>
          Time breakdown
        </Typography>
        <Typography variant="body2" sx={{ mb: 2 }}>
          Transit time runs from dispatch until receipt or arrival, including
          waiting before receipt. Other unknown gaps remain unmeasured. Pauses
          are separate from active processing. Each interval is counted once.
        </Typography>
        <Stack
          direction="row"
          useFlexGap
          spacing={1}
          sx={{ mb: 2, flexWrap: 'wrap' }}
        >
          {Object.entries(categories)
            .filter(([, seconds]) => seconds > 0)
            .map(([category, seconds]) => (
              <Chip
                key={category}
                variant="outlined"
                label={`${timeCategoryLabel(category)}: ${durationLabel(seconds)}${open?.category === category ? ' · running' : ''}`}
              />
            ))}
        </Stack>
        <Typography variant="body2">
          Full cycle, release to final unloading:{' '}
          {durationLabel(data.timing.cycleSeconds)}
        </Typography>
        {!!data.timing.missingEvents.length && (
          <Alert severity="info" sx={{ mt: 2 }}>
            Not separately recorded:{' '}
            {data.timing.missingEvents.map(codeLabel).join(', ')}. Unmeasured
            periods are not assigned invented timings.
          </Alert>
        )}
        <TableContainer sx={{ maxHeight: 300, mt: 2 }}>
          <Table size="small" aria-label="Lot time intervals">
            <TableHead>
              <TableRow>
                <TableCell>Category</TableCell>
                <TableCell>From</TableCell>
                <TableCell>To</TableCell>
                <TableCell>Duration</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {data.timing.intervals.map((interval, index) => (
                <TableRow key={index}>
                  <TableCell>{timeCategoryLabel(interval.category)}</TableCell>
                  <TableCell>{formatDateTime(interval.from)}</TableCell>
                  <TableCell>
                    {interval.running ? 'Running' : formatDateTime(interval.to)}
                  </TableCell>
                  <TableCell>
                    {durationLabel(
                      interval.seconds + (interval.running ? tick : 0),
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      </Paper>
      <Paper component="section" variant="outlined" sx={{ p: 3 }}>
        <Typography component="h2" variant="h6" sx={{ mb: 2 }}>
          Journey by station visit
        </Typography>
        <Accordion
          expanded={expanded === 'general'}
          onChange={(_, value) => setExpanded(value ? 'general' : false)}
        >
          <AccordionSummary expandIcon={<ExpandMoreIcon />}>
            <Typography>
              Preparation and lot-level changes · {general.length} events
            </Typography>
          </AccordionSummary>
          <AccordionDetails>
            <EventTable events={general} />
          </AccordionDetails>
        </Accordion>
        {data.visits.map((visit) => (
          <Accordion
            key={visit.id}
            expanded={expanded === visit.id}
            onChange={(_, value) => setExpanded(value ? visit.id : false)}
          >
            <AccordionSummary expandIcon={<ExpandMoreIcon />}>
              <Typography>
                Visit {visit.sequence_no} · {visit.station_name} ·{' '}
                {codeLabel(visit.status)} · {visit.events.length} events
              </Typography>
            </AccordionSummary>
            <AccordionDetails>
              <EventTable events={visit.events} />
            </AccordionDetails>
          </Accordion>
        ))}
      </Paper>
      <Paper component="section" variant="outlined" sx={{ p: 3 }}>
        <Typography component="h2" variant="h6" sx={{ mb: 2 }}>
          All recorded events
        </Typography>
        <TextField
          type="search"
          label="Search journey events"
          value={search}
          onChange={(event) => {
            setSearch(event.target.value);
            setPage(0);
          }}
          sx={{ mb: 2, width: '100%', maxWidth: 420 }}
        />
        <EventTable events={filtered.slice(page * size, page * size + size)} />
        <TablePagination
          component="div"
          count={filtered.length}
          page={page}
          rowsPerPage={size}
          rowsPerPageOptions={[10, 25, 50]}
          onPageChange={(_, value) => setPage(value)}
          onRowsPerPageChange={(event) => {
            setSize(Number(event.target.value));
            setPage(0);
          }}
        />
      </Paper>
      {data.qualityAvailable && (
        <Paper component="section" variant="outlined" sx={{ p: 3 }}>
          <Typography component="h2" variant="h6" sx={{ mb: 2 }}>
            Quality results
          </Typography>
          {!data.quality.length ? (
            <Typography>No recorded QC results.</Typography>
          ) : (
            <TableContainer>
              <Table size="small" aria-label="Lot quality history">
                <TableHead>
                  <TableRow>
                    {[
                      'Outcome',
                      'Passed',
                      'Rejected',
                      'Remarks',
                      'Operator',
                      'Completed',
                    ].map((label) => (
                      <TableCell key={label}>{label}</TableCell>
                    ))}
                  </TableRow>
                </TableHead>
                <TableBody>
                  {data.quality.map((record) => (
                    <TableRow key={String(record.id)}>
                      <TableCell>{codeLabel(String(record.outcome))}</TableCell>
                      <TableCell>
                        {formatQuantity(
                          Number(record.good_quantity),
                          summary.quantity_unit,
                        )}
                      </TableCell>
                      <TableCell>
                        {formatQuantity(
                          Number(record.rejected_quantity),
                          summary.quantity_unit,
                        )}
                      </TableCell>
                      <TableCell>{String(record.reason ?? '—')}</TableCell>
                      <TableCell>
                        {String(record.operator_name ?? 'Not recorded')}
                      </TableCell>
                      <TableCell>
                        {record.completed_at
                          ? formatDateTime(String(record.completed_at))
                          : 'Not recorded'}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          )}
        </Paper>
      )}
      <Paper component="section" variant="outlined" sx={{ p: 3 }}>
        <Typography component="h2" variant="h6" sx={{ mb: 2 }}>
          Compare lots in this group
        </Typography>
        {!summary.group_reference ? (
          <Typography>
            No production group was recorded for this lot.
          </Typography>
        ) : (
          <TableContainer>
            <Table size="small" aria-label="Production group comparison">
              <TableHead>
                <TableRow>
                  {[
                    'Lot',
                    'Quantity',
                    'Status',
                    'Progress',
                    'Recorded elapsed',
                  ].map((label) => (
                    <TableCell key={label}>{label}</TableCell>
                  ))}
                </TableRow>
              </TableHead>
              <TableBody>
                {data.groupLots.map((lot) => (
                  <TableRow key={String(lot.id)}>
                    <TableCell>
                      <Button
                        component={RouterLink}
                        to={`/lots/${String(lot.id)}`}
                      >
                        {String(lot.lot_number)}
                      </Button>
                    </TableCell>
                    <TableCell>
                      {formatQuantity(
                        lot.quantity as number | null,
                        lot.quantity_unit as string | null,
                      )}
                    </TableCell>
                    <TableCell>
                      {codeLabel(labels.statusLabel(String(lot.status)))}
                    </TableCell>
                    <TableCell>
                      {String(lot.completedRouteSteps ?? 0)}/
                      {String(lot.totalRouteSteps ?? 0)}
                    </TableCell>
                    <TableCell>
                      {durationLabel(
                        lot.recorded_elapsed_seconds as number | null,
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </Paper>
    </Stack>
  );
}
