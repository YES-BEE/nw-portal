import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, expect, it, vi } from 'vitest';
import { renderWithProviders } from '../../test/render';
import { LotQuickSearch } from './LotQuickSearch';
import * as api from './lotsApi';
import type { LotLookupResult } from './journeyTypes';

function lot(number: string, id = number): LotLookupResult {
  return {
    resourceType: 'LOT',
    resourceId: id,
    code: number,
    active: true,
    occupied: false,
    lotId: id,
    lotNumber: number,
    styleNumber: 'Style_CASE',
    quantity: 100,
    quantityUnit: 'KG',
    lotStatus: 'READY',
  };
}
beforeEach(() => {
  vi.spyOn(api, 'findLots').mockResolvedValue([]);
});
function setup() {
  renderWithProviders(
    <MemoryRouter>
      <LotQuickSearch />
      <Routes>
        <Route path="/" element={<h1>Current page</h1>} />
        <Route path="/lots/:lotId" element={<h1>Lot detail page</h1>} />
      </Routes>
    </MemoryRouter>,
  );
  return userEvent.setup();
}
it('suggests only lots and navigates directly on selection without a dialog', async () => {
  vi.mocked(api.findLots).mockResolvedValue([
    lot('LOT-001'),
    { ...lot('TR-001'), resourceType: 'TROLLEY' },
  ]);
  const user = setup();
  await user.type(screen.getByRole('combobox', { name: 'Find a Lot' }), 'LOT');
  await user.click(
    await screen.findByRole('option', { name: 'LOT-001 Style_CASE' }),
  );
  expect(
    await screen.findByRole('heading', { name: 'Lot detail page' }),
  ).toBeVisible();
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(screen.getByRole('combobox')).toHaveValue('');
});
it('opens an exact lot number with Enter even when other lots also match', async () => {
  vi.mocked(api.findLots).mockResolvedValue([
    lot('LOT-001-extra'),
    lot('LOT-001'),
  ]);
  const user = setup();
  await user.type(screen.getByRole('combobox'), 'lot-001{Enter}');
  expect(
    await screen.findByRole('heading', { name: 'Lot detail page' }),
  ).toBeVisible();
  expect(api.findLots).toHaveBeenCalledWith('lot-001', expect.any(AbortSignal));
});
it('keeps ambiguous and empty searches on the current page', async () => {
  vi.mocked(api.findLots).mockResolvedValue([lot('LOT-001'), lot('LOT-002')]);
  const user = setup();
  await user.type(screen.getByRole('combobox'), 'LOT{Enter}');
  expect(await screen.findAllByRole('option')).toHaveLength(2);
  expect(screen.getByRole('heading', { name: 'Current page' })).toBeVisible();
  vi.mocked(api.findLots).mockResolvedValue([]);
  await user.clear(screen.getByRole('combobox'));
  await user.type(screen.getByRole('combobox'), 'MISSING{Enter}');
  expect(await screen.findByText('No matching lots')).toBeVisible();
  expect(screen.getByRole('heading', { name: 'Current page' })).toBeVisible();
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});
it('ignores stale results when a newer search finishes first', async () => {
  let finishOld!: (rows: LotLookupResult[]) => void;
  vi.mocked(api.findLots)
    .mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finishOld = resolve;
        }),
    )
    .mockResolvedValue([lot('LOT-NEW')]);
  const user = setup();
  await user.type(screen.getByRole('combobox'), 'LOT-OLD');
  await waitFor(() => expect(api.findLots).toHaveBeenCalledTimes(1));
  const oldSignal = vi.mocked(api.findLots).mock.calls[0][1];
  await user.clear(screen.getByRole('combobox'));
  await user.type(screen.getByRole('combobox'), 'LOT-NEW');
  expect(
    await screen.findByRole('option', { name: 'LOT-NEW Style_CASE' }),
  ).toBeVisible();
  await act(async () => {
    finishOld([lot('LOT-OLD')]);
  });
  expect(oldSignal?.aborted).toBe(true);
  expect(
    screen.queryByRole('option', { name: 'LOT-OLD Style_CASE' }),
  ).not.toBeInTheDocument();
});
it('shows search failure inline and retries with Enter', async () => {
  vi.mocked(api.findLots)
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValue([lot('LOT-001')]);
  const user = setup();
  await user.type(screen.getByRole('combobox'), 'LOT-001');
  expect(
    await screen.findByText('Could not search lots. Press Enter to retry.'),
  ).toBeVisible();
  await user.keyboard('{Enter}');
  expect(
    await screen.findByRole('heading', { name: 'Lot detail page' }),
  ).toBeVisible();
});
