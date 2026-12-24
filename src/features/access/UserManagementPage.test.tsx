import type { ApiPage } from '../../api/collections';
import { apiPage } from '../../test/apiPage';
import { MemoryRouter } from 'react-router-dom';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiClient } from '../../api/client';
import { renderWithProviders } from '../../test/render';
import { userResponse, usersResponse } from '../../test/users';
import { accessRoleOptionsResponse } from '../../test/accessRoles';
import * as accessRolesApi from './accessRolesApi';
import { readSession, setAuthenticatedSession } from '../auth/session';
import { ACCESS_STORAGE_KEY } from '../../test/accessData';
import { UserManagementPage } from './UserManagementPage';
import type { UserResponse } from './types';

function renderPage() {
  return renderWithProviders(
    <MemoryRouter>
      <UserManagementPage />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.spyOn(apiClient, 'delete').mockResolvedValue({
    status: 200,
    data: { ...userResponse, enabled: false },
  });
  vi.spyOn(apiClient, 'post').mockResolvedValue({
    status: 200,
    data: userResponse,
  });
  vi.spyOn(accessRolesApi, 'getAccessRoleOptions').mockResolvedValue(
    accessRoleOptionsResponse,
  );
  localStorage.clear();
  vi.spyOn(apiClient, 'get').mockResolvedValue({
    status: 200,
    data: apiPage(usersResponse, undefined, 10),
  });
});

describe('backend user listing', () => {
  it('creates a user with a backend role code, empty assignments, and an unchanged password', async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByRole('rowheader', { name: 'admin' });
    await user.click(screen.getByRole('button', { name: 'Add User' }));
    await user.type(
      screen.getByRole('textbox', { name: /Username/ }),
      ' new.manager ',
    );
    await user.type(
      screen.getByRole('textbox', { name: /Display Name/ }),
      ' Process Manager ',
    );
    await user.type(screen.getByLabelText(/Initial Password/), '0042');
    const role = screen.getAllByRole('combobox', { name: /Role/ }).at(-1)!;
    await waitFor(() =>
      expect(role).not.toHaveAttribute('aria-disabled', 'true'),
    );
    await user.click(role);
    await user.click(screen.getByRole('option', { name: 'IT Admin' }));
    expect(screen.getByRole('combobox', { name: 'Status' })).toBeVisible();
    vi.mocked(apiClient.get).mockResolvedValue({
      status: 200,
      data: apiPage(
        [
          ...usersResponse,
          {
            ...userResponse,
            id: 'new-user-uuid',
            username: 'new.manager',
            display_name: 'Process Manager',
            role: 'ADMIN_IT',
          },
        ],
        undefined,
        10,
      ),
    });
    await user.click(screen.getByRole('button', { name: 'Save User' }));
    expect(apiClient.post).toHaveBeenCalledWith(
      'users',
      {
        username: 'new.manager',
        displayName: 'Process Manager',
        initialPassword: '0042',
        status: 'ACTIVE',
        role: 'ADMIN_IT',
        processAssignments: [],
      },
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
    expect(
      await screen.findByRole('rowheader', { name: 'new.manager' }),
    ).toBeVisible();
    expect(apiClient.get).toHaveBeenCalledTimes(2);
    expect(screen.queryByLabelText(/Initial Password/)).not.toBeInTheDocument();
    expect(screen.getByText('Changes saved successfully.')).toBeVisible();
    expect(localStorage.length).toBe(0);
  });

  it('validates required create fields before sending a POST', async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByRole('rowheader', { name: 'admin' });
    await user.click(screen.getByRole('button', { name: 'Add User' }));
    await user.click(screen.getByRole('button', { name: 'Save User' }));
    expect(
      screen.getByRole('textbox', { name: /Username/ }),
    ).toHaveAccessibleDescription('Enter a username.');
    expect(
      screen.getByRole('textbox', { name: /Display Name/ }),
    ).toHaveAccessibleDescription('Enter a display name.');
    expect(
      screen.getByLabelText(/Initial Password/),
    ).toHaveAccessibleDescription('Enter an initial password.');
    expect(screen.getByText('Select a role.')).toBeVisible();
    expect(apiClient.post).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByLabelText(/Initial Password/)).not.toBeInTheDocument();
  });

  it('lists returned backend users without using or changing local user records', async () => {
    const local = JSON.stringify({
      users: [
        { id: 'local', username: 'Local only', role: 'NW', status: 'Active' },
      ],
      roles: [],
    });
    localStorage.setItem(ACCESS_STORAGE_KEY, local);
    renderPage();
    await screen.findByRole('rowheader', { name: 'admin' });
    expect(apiClient.get).toHaveBeenCalledWith(
      'users',
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
    expect(screen.getAllByRole('rowheader')).toHaveLength(2);
    const admin = screen
      .getByRole('rowheader', { name: 'admin' })
      .closest('tr')!;
    expect(within(admin).getByText('Bootstrap NW')).toBeVisible();
    expect(within(admin).getByText('NW')).toBeVisible();
    expect(within(admin).getByText('Active')).toBeVisible();
    expect(screen.getByRole('rowheader', { name: 'operator' })).toBeVisible();
    expect(screen.getByText(/of 2$/)).toBeVisible();
    expect(screen.queryByText('Local only')).not.toBeInTheDocument();
    expect(localStorage.getItem(ACCESS_STORAGE_KEY)).toBe(local);
    expect(screen.getByRole('button', { name: 'Add User' })).toBeEnabled();
    expect(
      screen.queryByRole('button', { name: 'Edit admin' }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Delete admin' }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Delete operator' }),
    ).not.toBeInTheDocument();
  });

  it('shows a loader until the request completes, with no false empty or error state', async () => {
    let resolve!: (response: {
      status: number;
      data: ApiPage<UserResponse>;
    }) => void;
    vi.mocked(apiClient.get).mockReturnValue(
      new Promise((done) => {
        resolve = done;
      }),
    );
    renderPage();
    expect(screen.getByRole('progressbar')).toBeVisible();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.queryByText('No users found.')).not.toBeInTheDocument();
    expect(screen.getByRole('searchbox')).toBeEnabled();
    await act(async () =>
      resolve({ status: 200, data: apiPage(usersResponse, undefined, 10) }),
    );
    expect(screen.getAllByRole('rowheader')).toHaveLength(2);
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
  });

  it('shows an empty backend page', async () => {
    vi.mocked(apiClient.get).mockResolvedValue({
      status: 200,
      data: { items: [], page: 0, size: 10, totalElements: 0 },
    });
    renderPage();
    expect(await screen.findByText('No users found.')).toBeVisible();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('displays a backend service reason and retries only when requested', async () => {
    vi.mocked(apiClient.get).mockResolvedValueOnce({
      status: 503,
      data: { detail: 'Maintenance in progress' },
    });
    const user = userEvent.setup();
    renderPage();
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Maintenance in progress',
    );
    expect(apiClient.get).toHaveBeenCalledTimes(1);
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    await screen.findByRole('rowheader', { name: 'admin' });
    expect(apiClient.get).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('preserves access-denied reasons without offering a futile retry', async () => {
    vi.mocked(apiClient.get).mockResolvedValue({
      status: 403,
      data: { detail: 'Missing module access: users', code: 'ACCESS_DENIED' },
    });
    renderPage();
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Missing module access: users',
    );
    expect(
      screen.queryByRole('button', { name: 'Try again' }),
    ).not.toBeInTheDocument();
    expect(screen.queryByText('No users found.')).not.toBeInTheDocument();
  });

  it.each([
    { status: 401, data: '' },
    {
      status: 403,
      data: {
        status: 403,
        type: 'about:blank',
        title: 'Forbidden',
        code: 'ACCESS_DENIED',
        detail: 'Role changed; log in again',
      },
    },
  ])(
    'offers sign-in again when authentication is required: %j',
    async (response) => {
      setAuthenticatedSession({
        user: { id: 'admin', username: 'admin', role: 'NW', status: 'Active' },
        modules: ['users'],
      });
      vi.mocked(apiClient.get).mockResolvedValue(response);
      const user = userEvent.setup();
      renderPage();
      await screen.findByRole('alert');
      await user.click(screen.getByRole('button', { name: 'Back to sign in' }));
      expect(readSession()).toBeNull();
    },
  );

  it.each([500, 502, 503, 504])(
    'handles HTML or empty service failures gracefully: HTTP %s',
    async (status) => {
      vi.mocked(apiClient.get).mockResolvedValue({
        status,
        data: status === 500 ? '' : '<html>Internal proxy diagnostics</html>',
      });
      renderPage();
      expect(await screen.findByRole('alert')).toHaveTextContent(
        'Users are temporarily unavailable',
      );
      expect(screen.getByRole('alert')).toHaveTextContent(`HTTP ${status}`);
      expect(
        screen.queryByText('Internal proxy diagnostics'),
      ).not.toBeInTheDocument();
      expect(screen.queryByText(/rate limit/i)).not.toBeInTheDocument();
    },
  );

  it('shows connectivity guidance when no response is available', async () => {
    vi.mocked(apiClient.get).mockRejectedValue(new Error('Network Error'));
    renderPage();
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Check your connection',
    );
  });

  it.each([
    {},
    [{ ...userResponse, enabled: 'true' }],
    [{ ...userResponse, role: undefined }],
    [{ ...userResponse, created_at: 'invalid' }],
    [{ ...userResponse, processAssignments: [{}] }],
    [userResponse, userResponse],
  ])('rejects malformed or duplicate user records: %j', async (data) => {
    vi.mocked(apiClient.get).mockResolvedValue({ status: 200, data });
    renderPage();
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Unable to read users',
    );
    expect(screen.queryAllByRole('rowheader')).toHaveLength(0);
  });

  it('cancels the request on exit and fetches again on return', async () => {
    vi.mocked(apiClient.get).mockReturnValueOnce(new Promise(() => {}));
    const { unmount } = renderPage();
    const signal = vi.mocked(apiClient.get).mock.calls[0][1]?.signal;
    unmount();
    expect(signal?.aborted).toBe(true);
    renderPage();
    await waitFor(() =>
      expect(screen.getAllByRole('rowheader')).toHaveLength(2),
    );
    expect(apiClient.get).toHaveBeenCalledTimes(2);
  });
});
