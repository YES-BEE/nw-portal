import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { renderWithProviders } from '../../test/render';
import { passwordPolicy, pinPolicy } from '../../test/credentialPolicy';
import { getCredentialPolicy } from './credentialPolicy';
import { apiClient } from '../../api/client';
import { LoginPage } from './LoginPage';
import { UserForm } from '../access/UserForm';
import { UserPinReset } from '../access/UserPinReset';
import * as roles from '../access/accessRolesApi';
import { accessRoleOptionsResponse } from '../../test/accessRoles';
import { userResponse } from '../../test/users';

beforeEach(() => {
  vi.spyOn(apiClient, 'post').mockResolvedValue({
    status: 401,
    data: { detail: 'Bad credentials' },
  });
});
it('blocks sign-in when discovery fails and recovers using the retry action', async () => {
  vi.mocked(getCredentialPolicy).mockRejectedValueOnce(new Error('Offline'));
  renderWithProviders(
    <MemoryRouter>
      <LoginPage />
    </MemoryRouter>,
  );
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Unable to load sign-in requirements',
  );
  expect(screen.getByRole('button', { name: 'Sign In' })).toBeDisabled();
  await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
  await waitFor(() =>
    expect(screen.getByRole('button', { name: 'Sign In' })).toBeEnabled(),
  );
  expect(getCredentialPolicy).toHaveBeenCalledTimes(2);
  expect(apiClient.post).not.toHaveBeenCalled();
});
it('applies password bounds to login and preserves the exact password', async () => {
  vi.mocked(getCredentialPolicy).mockResolvedValue(passwordPolicy);
  const user = userEvent.setup();
  renderWithProviders(
    <MemoryRouter>
      <LoginPage />
    </MemoryRouter>,
  );
  await user.type(screen.getByLabelText('Username', { exact: true }), 'admin');
  await user.type(screen.getByLabelText('Password', { exact: true }), '0042');
  await user.click(screen.getByRole('button', { name: 'Sign In' }));
  expect(apiClient.post).not.toHaveBeenCalled();
  const input = screen.getByLabelText('Password', { exact: true });
  expect(input).toHaveAccessibleDescription(/between 12 and 128/);
  await user.clear(input);
  await user.type(input, ' exact password ');
  await user.click(screen.getByRole('button', { name: 'Sign In' }));
  expect(apiClient.post).toHaveBeenCalledWith(
    'auth/login',
    expect.objectContaining({ password: ' exact password ' }),
    expect.anything(),
  );
});
it('uses configured password bounds and preserves exact text on user creation', async () => {
  vi.mocked(getCredentialPolicy).mockResolvedValue({
    ...passwordPolicy,
    minLength: 3,
    maxLength: 3,
    existingCredential: { minLength: 3, maxLength: 3, digitsOnly: false },
  });
  vi.spyOn(roles, 'getAccessRoleOptions').mockResolvedValue(
    accessRoleOptionsResponse,
  );
  const create = vi.fn().mockResolvedValue(undefined);
  const user = userEvent.setup();
  renderWithProviders(<UserForm onClose={vi.fn()} onCreate={create} />);
  await user.type(screen.getByLabelText(/Username/), 'new.user');
  await user.type(screen.getByLabelText(/Display Name/), 'New User');
  const role = screen.getByRole('combobox', { name: /Role/ });
  await waitFor(() =>
    expect(role).not.toHaveAttribute('aria-disabled', 'true'),
  );
  await user.click(role);
  await user.click(screen.getByRole('option', { name: 'IT Admin' }));
  const password = screen.getByLabelText(/Initial Password/);
  expect(password).not.toHaveAttribute('maxlength');
  fireEvent.change(password, { target: { value: '😀😀' } });
  fireEvent.submit(password.closest('form')!);
  expect(create).not.toHaveBeenCalled();
  expect(password).toHaveAccessibleDescription(/between 3 and 3/);
  fireEvent.change(password, { target: { value: ' 😀 ' } });
  fireEvent.submit(password.closest('form')!);
  await waitFor(() =>
    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({ initialPassword: ' 😀 ' }),
      expect.anything(),
    ),
  );
});
it('uses password labels and preserves text for administrator resets', async () => {
  vi.mocked(getCredentialPolicy).mockResolvedValue(passwordPolicy);
  vi.spyOn(apiClient, 'put').mockResolvedValue({
    status: 200,
    data: userResponse,
  });
  renderWithProviders(
    <UserPinReset
      userId={userResponse.id}
      disabled={false}
      onBusyChange={vi.fn()}
    />,
  );
  const password = await screen.findByLabelText(/Temporary password/);
  const value = ' exact secret 😀 ';
  fireEvent.change(password, { target: { value } });
  await userEvent.click(screen.getByRole('button', { name: 'Reset password' }));
  expect(apiClient.put).toHaveBeenCalledWith(
    `users/${userResponse.id}/password`,
    { temporaryPassword: value },
    expect.anything(),
  );
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'password reset successfully',
  );
});
it('keeps the four-digit enrollment limit for PIN resets', async () => {
  vi.mocked(getCredentialPolicy).mockResolvedValue(pinPolicy);
  renderWithProviders(
    <UserPinReset
      userId={userResponse.id}
      disabled={false}
      onBusyChange={vi.fn()}
    />,
  );
  const input = await screen.findByLabelText(/Temporary PIN/);
  fireEvent.change(input, { target: { value: '0042' } });
  fireEvent.change(input, { target: { value: '00425' } });
  expect(input).toHaveValue('0042');
});
