import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, it, vi } from 'vitest';
import { apiClient } from '../../api/client';
import { renderWithProviders } from '../../test/render';
import { accessRoleOptionsResponse } from '../../test/accessRoles';
import { userResponse } from '../../test/users';
import * as accessRolesApi from './accessRolesApi';
import { UserForm } from './UserForm';

beforeEach(() => {
  vi.spyOn(accessRolesApi, 'getAccessRoleOptions').mockResolvedValue(
    accessRoleOptionsResponse,
  );
  vi.spyOn(apiClient, 'put').mockResolvedValue({
    status: 200,
    data: { ...userResponse, must_change_password: true },
  });
});
function setup() {
  const onUpdate = vi.fn().mockResolvedValue(undefined);
  const onReload = vi.fn();
  const onClose = vi.fn();
  return {
    user: userEvent.setup(),
    onUpdate,
    onReload,
    onClose,
    ...renderWithProviders(
      <UserForm
        initial={{ ...userResponse, must_change_password: false }}
        onUpdate={onUpdate}
        onClose={onClose}
        onReload={onReload}
      />,
    ),
  };
}
it('resets a PIN separately, preserves unsaved profile edits, and clears the successful PIN', async () => {
  const { user, onUpdate, onClose } = setup();
  const name = screen.getByRole('textbox', { name: /Display Name/ });
  await user.clear(name);
  await user.type(name, 'Unsaved name');
  const pin = screen.getByLabelText(/Temporary PIN/);
  expect(pin).toHaveValue('');
  expect(pin).toHaveAttribute('maxlength', '4');
  expect(pin).toHaveAttribute('placeholder', 'Enter a 4-digit temporary PIN');
  await user.type(pin, '0042');
  await user.click(screen.getByRole('button', { name: 'Reset PIN' }));
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'PIN reset successfully',
  );
  expect(pin).toHaveValue('');
  expect(name).toHaveValue('Unsaved name');
  expect(onUpdate).not.toHaveBeenCalled();
  expect(onClose).not.toHaveBeenCalled();
  expect(apiClient.put).toHaveBeenCalledExactlyOnceWith(
    `users/${userResponse.id}/password`,
    { temporaryPassword: '0042' },
    expect.objectContaining({ signal: expect.any(AbortSignal) }),
  );
});
it('requires four digits and handles Enter without submitting profile changes', async () => {
  const { user, onUpdate } = setup();
  const pin = screen.getByLabelText(/Temporary PIN/);
  await user.type(pin, '12');
  await user.keyboard('{Enter}');
  expect(pin).toHaveAccessibleDescription('Enter a 4-digit number.');
  expect(apiClient.put).not.toHaveBeenCalled();
  expect(onUpdate).not.toHaveBeenCalled();
  await user.type(pin, '34{Enter}');
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'PIN reset successfully',
  );
  expect(onUpdate).not.toHaveBeenCalled();
});
it('does not reset a PIN when saving ordinary user edits', async () => {
  const { user, onUpdate } = setup();
  await user.type(screen.getByLabelText(/Temporary PIN/), '123');
  await user.click(screen.getByRole('button', { name: 'Save User' }));
  await waitFor(() => expect(onUpdate).toHaveBeenCalledOnce());
  expect(apiClient.put).not.toHaveBeenCalled();
  expect(onUpdate.mock.calls[0][0]).not.toHaveProperty('temporaryPassword');
});
it('blocks repeated resets, profile saves and cancel while resetting, and cancels on unmount', async () => {
  vi.mocked(apiClient.put).mockImplementation(() => new Promise(() => {}));
  const { user, onUpdate, onClose, unmount } = setup();
  await user.type(screen.getByLabelText(/Temporary PIN/), '3077');
  await user.click(screen.getByRole('button', { name: 'Reset PIN' }));
  expect(
    screen.getByRole('button', { name: 'Resetting PIN...' }),
  ).toBeDisabled();
  expect(screen.getByRole('button', { name: 'Save User' })).toBeDisabled();
  expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled();
  fireEvent.submit(
    screen.getByRole('textbox', { name: /Username/ }).closest('form')!,
  );
  expect(onUpdate).not.toHaveBeenCalled();
  expect(onClose).not.toHaveBeenCalled();
  const signal = vi.mocked(apiClient.put).mock.calls[0][2]!
    .signal! as AbortSignal;
  unmount();
  expect(signal.aborted).toBe(true);
});
it('retains the PIN after validation failure and permits a corrected retry', async () => {
  vi.mocked(apiClient.put).mockResolvedValueOnce({
    status: 400,
    data: {
      code: 'VALIDATION_FAILED',
      detail: 'Request validation failed',
      fieldErrors: { temporaryPassword: 'PIN rejected by backend' },
    },
  });
  const { user } = setup();
  const pin = screen.getByLabelText(/Temporary PIN/);
  await user.type(pin, '1234');
  await user.click(screen.getByRole('button', { name: 'Reset PIN' }));
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Request validation failed',
  );
  expect(pin).toHaveValue('1234');
  expect(pin).toHaveAccessibleDescription('PIN rejected by backend');
  await user.clear(pin);
  await user.type(pin, '5678');
  await user.click(screen.getByRole('button', { name: 'Reset PIN' }));
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'PIN reset successfully',
  );
});
it.each([403, 404])(
  'handles reset failure %s without reporting success',
  async (status) => {
    vi.mocked(apiClient.put).mockResolvedValue({
      status,
      data: {
        detail:
          status === 403
            ? 'Missing module access: users'
            : 'Requested resource was not found',
      },
    });
    const { user, onReload } = setup();
    await user.type(screen.getByLabelText(/Temporary PIN/), '1234');
    await user.click(screen.getByRole('button', { name: 'Reset PIN' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Unable to reset PIN',
    );
    expect(
      screen.queryByText(/PIN reset successfully/),
    ).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reset PIN' })).toBeDisabled();
    if (status === 404) {
      await user.click(screen.getByRole('button', { name: 'Reload users' }));
      expect(onReload).toHaveBeenCalledOnce();
    }
  },
);
