import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, expect, it, vi } from 'vitest';
import { renderWithProviders } from '../../test/render';
import { apiPage } from '../../test/apiPage';
import { userResponse } from '../../test/users';
import * as api from './usersApi';
import { UserDetailsPage } from './UserDetailsPage';

const record = {
  ...userResponse,
  role: 'PRODUCTION_MANAGER',
  must_change_password: false,
};
beforeEach(() => {
  vi.spyOn(api, 'getUser').mockResolvedValue(record);
  vi.spyOn(api, 'getUserHistory').mockImplementation(async (_id, query) =>
    apiPage([], undefined, query.size),
  );
  vi.spyOn(api, 'deleteUser').mockResolvedValue({
    ...record,
    enabled: false,
    status: 'INACTIVE',
  });
  vi.spyOn(api, 'setUserStatus').mockResolvedValue({
    ...record,
    enabled: true,
    status: 'ACTIVE',
  });
});
function setup() {
  return renderWithProviders(
    <MemoryRouter initialEntries={[`/users/${record.id}`]}>
      <Routes>
        <Route path="/users/:userId" element={<UserDetailsPage />} />
      </Routes>
    </MemoryRouter>,
  );
}
it('deactivates from details with confirmation and reloads the same account', async () => {
  const user = userEvent.setup();
  setup();
  await user.click(await screen.findByRole('button', { name: 'Deactivate' }));
  expect(screen.getByRole('dialog')).toHaveTextContent(
    'Their account and history will be retained',
  );
  expect(api.deleteUser).not.toHaveBeenCalled();
  await user.click(
    within(screen.getByRole('dialog')).getByRole('button', {
      name: 'Deactivate',
    }),
  );
  await waitFor(() =>
    expect(api.deleteUser).toHaveBeenCalledWith(
      record.id,
      expect.any(AbortSignal),
    ),
  );
  await waitFor(() => expect(api.getUser).toHaveBeenCalledTimes(2));
});
it('offers activation for an inactive account', async () => {
  vi.mocked(api.getUser).mockResolvedValue({
    ...record,
    enabled: false,
    status: 'INACTIVE',
  });
  setup();
  await userEvent.click(
    await screen.findByRole('button', { name: 'Activate' }),
  );
  await waitFor(() =>
    expect(api.setUserStatus).toHaveBeenCalledWith(record.id, 'ACTIVE'),
  );
});
it('shows actor, timestamp and before/after account changes', async () => {
  vi.mocked(api.getUserHistory).mockImplementation(async (_id, query) =>
    apiPage(
      [
        {
          id: 'event',
          event_type: 'EDITED',
          created_at: '2026-12-23T09:00:00Z',
          actor_name: 'Factory Admin',
          before: { display_name: 'Before' },
          after: { display_name: 'After' },
        },
      ],
      undefined,
      query.size,
    ),
  );
  setup();
  expect(await screen.findByText('Factory Admin')).toBeVisible();
  expect(screen.queryByText('Before')).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'View changes' }));
  const dialog = within(
    screen.getByRole('dialog', { name: 'Account changes' }),
  );
  expect(dialog.getByRole('table')).toBeVisible();
  expect(
    dialog.getByRole('row', { name: 'Display Name Before After' }),
  ).toBeVisible();
  await userEvent.click(dialog.getByRole('button', { name: 'Close' }));
  await waitFor(() =>
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
  );
});
