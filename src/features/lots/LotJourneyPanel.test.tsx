import { screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { it, expect, vi } from 'vitest';
import { apiClient } from '../../api/client';
import { renderWithProviders } from '../../test/render';
import { lotJourneyResponse } from '../../test/lots';
import { LotJourneyPanel } from './LotJourneyPanel';
it('uses the shared read only journey and distinguishes physical location from destination', async () => {
  vi.spyOn(apiClient, 'get').mockResolvedValue({
    status: 200,
    data: lotJourneyResponse,
  });
  const post = vi.spyOn(apiClient, 'post');
  renderWithProviders(
    <MemoryRouter>
      <LotJourneyPanel lotId="lot-id" />
    </MemoryRouter>,
  );
  expect(await screen.findByText('Trolley TR-01')).toBeVisible();
  expect(screen.getByText('Washing')).toBeVisible();
  expect(screen.getByText(/Final Unloading/)).toBeVisible();
  expect(screen.getAllByText('200 kg').length).toBeGreaterThan(0);
  expect(apiClient.get).toHaveBeenCalledWith(
    'lots/lot-id/journey',
    expect.anything(),
  );
  expect(post).not.toHaveBeenCalled();
});
it('formats journey codes while preserving names, resource identifiers and remarks', async () => {
  const event = {
    ...lotJourneyResponse.events[0],
    type: 'QUANTITY_CHANGED',
    actor: 'QA Admin',
    process: 'QC_Check',
    resource: 'TR-ABC_01',
    fromLocation: 'PROCESS_AREA',
    toLocation: 'Trolley TR-ABC_01',
    reason: 'KEEP original Remark_CASE',
    detail: { before: 190, after: 200, unit: 'KG' },
  };
  vi.spyOn(apiClient, 'get').mockResolvedValue({
    status: 200,
    data: {
      ...lotJourneyResponse,
      summary: {
        ...lotJourneyResponse.summary,
        confirmed_location: 'PROCESS_AREA · QC_Line A',
      },
      route: [
        {
          id: 'step',
          visit_sequence: 1,
          station_name: 'QC_Line A',
          process_sequence: 1,
          process_name: 'QC_Check',
          quality: true,
          status: 'IN_PROGRESS',
        },
      ],
      visits: [
        {
          id: 'visit',
          sequence_no: 1,
          station_name: 'QC_Line A',
          status: 'READY_FOR_DISPATCH',
          events: [],
        },
      ],
      events: [event],
      groupLots: [
        { ...lotJourneyResponse.summary, status: 'READY_FOR_DISPATCH' },
      ],
      timing: {
        ...lotJourneyResponse.timing,
        categories: { TRANSIT: 60 },
        intervals: [
          {
            category: 'TRANSIT',
            from: '2026-11-12T09:00:00Z',
            to: '2026-11-12T09:01:00Z',
            seconds: 60,
            running: false,
          },
        ],
      },
    },
  });
  renderWithProviders(
    <MemoryRouter>
      <LotJourneyPanel lotId="lot-id" />
    </MemoryRouter>,
  );
  expect(await screen.findByText('Process Area · QC_Line A')).toBeVisible();
  expect(screen.getByText('In Progress')).toBeVisible();
  expect(screen.getByText('Partial Reject')).toBeVisible();
  expect(screen.getByText('Ready For Dispatch')).toBeVisible();
  expect(screen.getByText('Transit Time')).toBeVisible();
  expect(screen.getByText('Transit Time: 0h 1m 0s')).toBeVisible();
  const events = within(
    screen.getByRole('table', { name: 'Recorded journey events' }),
  );
  expect(events.getByText('Quantity Changed')).toBeVisible();
  expect(events.getByText('QA Admin')).toBeVisible();
  expect(events.getByText('QC_Check')).toBeVisible();
  expect(events.getByText('TR-ABC_01')).toBeVisible();
  expect(events.getByText('KEEP original Remark_CASE')).toBeVisible();
  expect(events.getByText('190 → 200 kg')).toBeVisible();
  expect(events.getByText('Process Area → Trolley TR-ABC_01')).toBeVisible();
  expect(screen.queryByText('IN_PROGRESS')).not.toBeInTheDocument();
  expect(screen.queryByText('PARTIAL_REJECT')).not.toBeInTheDocument();
});
