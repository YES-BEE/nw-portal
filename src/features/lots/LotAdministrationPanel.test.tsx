import { beforeEach, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { renderWithProviders } from '../../test/render';
import { apiClient } from '../../api/client';
import { lotResponse } from '../../test/lots';
import { LotAdministrationPanel } from './LotAdministrationPanel';
import type { LotAdministration } from './administrationTypes';
const cancelled = { ...lotResponse, status: 'CANCELLED' };
const administration: LotAdministration = {
  permissions: { cancel: true, resume: true, confirmRemoval: true },
  resources: [
    { id: 'trolley', type: 'TROLLEY', name: 'Trolley 1' },
    { id: 'storage', type: 'STORAGE', name: 'Storage 1' },
  ],
  cancellation: {
    reason: 'Order suspended',
    cancelled_at: '2026-12-25T08:00:00Z',
  },
  lotVersion: 8,
  styleVersion: 2,
  routeChanged: false,
  recordedLocation: {
    known: true,
    type: 'PROCESS_AREA',
    id: 'station',
    name: 'Washing station',
  },
  remainingRoute: [{ station_name: 'Washing', process_name: 'Wash' }],
  completedWork: [],
};
beforeEach(() => {
  vi.spyOn(apiClient, 'get').mockResolvedValue({
    status: 200,
    data: administration,
  });
  vi.spyOn(apiClient, 'post').mockResolvedValue({
    status: 200,
    data: { ...lotResponse, status: 'AT_STATION' },
  });
});
function renderPanel(data = administration, lot = cancelled) {
  vi.mocked(apiClient.get).mockResolvedValue({ status: 200, data });
  const saved = vi.fn(),
    cancel = vi.fn();
  renderWithProviders(
    <MemoryRouter>
      <LotAdministrationPanel lot={lot} onCancel={cancel} onSaved={saved} />
    </MemoryRouter>,
  );
  return { saved, cancel };
}
it('keeps allocations visible and releases only resources explicitly confirmed as emptied', async () => {
  const { saved } = renderPanel();
  const user = userEvent.setup();
  await user.click(
    await screen.findByRole('button', { name: 'Confirm removal' }),
  );
  const dialog = within(screen.getByRole('dialog'));
  await user.click(dialog.getByRole('button', { name: 'Confirm removal' }));
  expect(apiClient.post).not.toHaveBeenCalled();
  await user.click(
    dialog.getByRole('checkbox', { name: 'Trolley: Trolley 1' }),
  );
  await user.type(
    dialog.getByRole('textbox', { name: /Reason/ }),
    'Garments removed',
  );
  await user.click(dialog.getByRole('button', { name: 'Confirm removal' }));
  await waitFor(() => expect(saved).toHaveBeenCalledOnce());
  expect(apiClient.post).toHaveBeenCalledWith(
    'lots/lot-id/confirm-removal',
    { version: 8, resourceIds: ['trolley'], reason: 'Garments removed' },
    expect.anything(),
  );
});
it('shows the recorded location and requires reason and verification before reactivating', async () => {
  const { saved } = renderPanel();
  const user = userEvent.setup();
  await user.click(
    await screen.findByRole('button', { name: 'Reactivate lot' }),
  );
  const dialog = within(screen.getByRole('dialog'));
  expect(
    dialog.getByRole('table', { name: 'Remaining route' }),
  ).toHaveTextContent('Washing');
  await user.click(dialog.getByRole('button', { name: 'Reactivate lot' }));
  expect(apiClient.post).not.toHaveBeenCalled();
  expect(dialog.getByText('Washing station')).toBeVisible();
  expect(dialog.getByText(/It does not restart processing/)).toBeVisible();
  expect(
    dialog.queryByRole('textbox', { name: /physical location/i }),
  ).not.toBeInTheDocument();
  await user.type(
    dialog.getByRole('textbox', { name: /Reason/ }),
    'Order restarted',
  );
  await user.click(dialog.getByRole('button', { name: 'Reactivate lot' }));
  expect(apiClient.post).not.toHaveBeenCalled();
  await user.click(dialog.getByRole('checkbox', { name: /I have verified/ }));
  await user.click(dialog.getByRole('button', { name: 'Reactivate lot' }));
  await waitFor(() => expect(saved).toHaveBeenCalledOnce());
  expect(apiClient.post).toHaveBeenCalledWith(
    'lots/lot-id/resume-production',
    {
      version: 8,
      styleVersion: 2,
      quantity: lotResponse.quantity,
      confirmed: true,
      reason: 'Order restarted',
    },
    expect.anything(),
  );
});
it('shows only the actions allowed by the backend', async () => {
  renderPanel({
    ...administration,
    permissions: { cancel: false, resume: false, confirmRemoval: true },
  });
  expect(
    await screen.findByRole('button', { name: 'Confirm removal' }),
  ).toBeVisible();
  expect(
    screen.queryByRole('button', { name: 'Reactivate lot' }),
  ).not.toBeInTheDocument();
});
it('offers cancellation for an authorised active lot', async () => {
  const { cancel } = renderPanel(
    { ...administration, cancellation: null },
    lotResponse,
  );
  const user = userEvent.setup();
  await user.click(await screen.findByRole('button', { name: 'Cancel lot' }));
  expect(cancel).toHaveBeenCalledOnce();
});
it('keeps a stale request open and requires refresh without claiming success', async () => {
  vi.mocked(apiClient.post).mockResolvedValue({
    status: 409,
    data: {
      code: 'LOT_CHANGED',
      detail: 'The lot changed. Refresh before continuing',
    },
  });
  const { saved } = renderPanel();
  const user = userEvent.setup();
  await user.click(
    await screen.findByRole('button', { name: 'Confirm removal' }),
  );
  const dialog = within(screen.getByRole('dialog'));
  await user.click(
    dialog.getByRole('checkbox', { name: 'Storage: Storage 1' }),
  );
  await user.type(dialog.getByRole('textbox', { name: /Reason/ }), 'Removed');
  await user.click(dialog.getByRole('button', { name: 'Confirm removal' }));
  expect(
    await dialog.findByText('The lot changed. Refresh before continuing'),
  ).toBeVisible();
  await waitFor(() =>
    expect(
      dialog.getByRole('button', { name: 'Confirm removal' }),
    ).toBeDisabled(),
  );
  expect(saved).not.toHaveBeenCalled();
});
it('blocks resume when a recipe conflicts with completed work but still allows removal', async () => {
  renderPanel({
    ...administration,
    resumeBlockedReason: 'Completed work conflicts with the latest route',
  });
  expect(
    await screen.findByText('Completed work conflicts with the latest route'),
  ).toBeVisible();
  expect(
    screen.queryByRole('button', { name: 'Reactivate lot' }),
  ).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Confirm removal' })).toBeVisible();
});

it('blocks resume for an unknown location even when a server blocked reason is missing', async () => {
  renderPanel({
    ...administration,
    recordedLocation: { known: false, type: 'UNKNOWN', name: 'Not recorded' },
  });
  expect(
    await screen.findByText(
      'Lot reactivation is blocked until a reliable physical location is recorded.',
    ),
  ).toBeVisible();
  expect(
    screen.queryByRole('button', { name: 'Reactivate lot' }),
  ).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Confirm removal' })).toBeVisible();
});
