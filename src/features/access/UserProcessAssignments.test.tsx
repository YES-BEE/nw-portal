import { useState } from 'react';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, it, vi } from 'vitest';
import { renderWithProviders } from '../../test/render';
import * as api from './usersApi';
import * as roles from './accessRolesApi';
import { UserProcessSelect } from './UserProcessSelect';
import { UserForm } from './UserForm';
import type { UserProcessAssignmentRequest } from './types';
const processes = [
  {
    id: 'wash',
    name: 'Washing',
    station_id: 'station-one',
    stationNumber: '01',
  },
  { id: 'dry', name: 'Drying', station_id: 'station-two', stationNumber: '02' },
];
beforeEach(() => {
  vi.spyOn(api, 'getUserProcessOptions').mockResolvedValue(processes);
  vi.spyOn(roles, 'getAccessRoleOptions').mockResolvedValue([
    { code: 'PROCESS_MANAGER', name: 'Process Manager' },
    { code: 'SUPERVISOR', name: 'Supervisor' },
    { code: 'STYLE_CONFIGURATOR', name: 'Style Configurator' },
  ]);
});
function Harness() {
  const [value, setValue] = useState<UserProcessAssignmentRequest[]>([]);
  return (
    <>
      <UserProcessSelect
        value={value}
        onChange={setValue}
        onReadyChange={vi.fn()}
        disabled={false}
      />
      <output data-testid="selected">{JSON.stringify(value)}</output>
    </>
  );
}
it('selects processes from multiple stations using process names', async () => {
  const user = userEvent.setup();
  renderWithProviders(<Harness />);
  const select = screen.getByRole('combobox', { name: 'Assigned Processes' });
  await waitFor(() =>
    expect(select).not.toHaveAttribute('aria-disabled', 'true'),
  );
  await user.click(select);
  await user.click(screen.getByRole('option', { name: /Washing/ }));
  await user.click(screen.getByRole('option', { name: /Drying/ }));
  await user.keyboard('{Escape}');
  expect(screen.getByTestId('selected')).toHaveTextContent(
    '[{"processId":"wash","activeOnShift":true},{"processId":"dry","activeOnShift":true}]',
  );
  expect(select).toHaveTextContent('Washing');
  expect(select).toHaveTextContent('Drying');
});
it('disables empty process options and displays a clear empty state', async () => {
  vi.mocked(api.getUserProcessOptions).mockResolvedValue([]);
  renderWithProviders(<Harness />);
  const select = screen.getByRole('combobox', { name: 'Assigned Processes' });
  await waitFor(() =>
    expect(select).toHaveTextContent('No processes available'),
  );
  expect(select).toHaveAttribute('aria-disabled', 'true');
  await userEvent.click(select);
  expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
});
async function fillUser(role: string) {
  const create = vi.fn().mockResolvedValue(undefined),
    user = userEvent.setup();
  renderWithProviders(<UserForm onClose={vi.fn()} onCreate={create} />);
  await user.type(
    screen.getByRole('textbox', { name: /Username/ }),
    'new.user',
  );
  await user.type(
    screen.getByRole('textbox', { name: /Display Name/ }),
    'New User',
  );
  await user.type(screen.getByLabelText(/Initial Password/), '4826');
  const select = screen.getByRole('combobox', { name: /Role/ });
  await waitFor(() =>
    expect(select).not.toHaveAttribute('aria-disabled', 'true'),
  );
  await user.click(select);
  await user.click(screen.getByRole('option', { name: role }));
  return { create, user };
}
it.each(['Process Manager', 'Supervisor'])(
  'creates %s with explicit process assignments and no station payload',
  async (role) => {
    const { user, create } = await fillUser(role);
    const select = screen.getByRole('combobox', { name: 'Assigned Processes' });
    await waitFor(() =>
      expect(select).not.toHaveAttribute('aria-disabled', 'true'),
    );
    await user.click(select);
    await user.click(screen.getByRole('option', { name: /Washing/ }));
    await user.keyboard('{Escape}');
    await user.click(screen.getByRole('button', { name: 'Save User' }));
    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({
        processAssignments: [{ processId: 'wash', activeOnShift: true }],
      }),
      expect.any(AbortSignal),
    );
    expect(create.mock.calls[0][0]).not.toHaveProperty('stationAssignments');
  },
);
it('keeps Style Configurator free of assignment fields and lookups', async () => {
  const { user, create } = await fillUser('Style Configurator');
  expect(
    screen.queryByRole('combobox', { name: 'Assigned Processes' }),
  ).not.toBeInTheDocument();
  expect(
    screen.queryByRole('combobox', { name: 'Assigned stations' }),
  ).not.toBeInTheDocument();
  expect(api.getUserProcessOptions).not.toHaveBeenCalled();
  await user.click(screen.getByRole('button', { name: 'Save User' }));
  expect(create).toHaveBeenCalledWith(
    expect.objectContaining({
      role: 'STYLE_CONFIGURATOR',
      processAssignments: [],
    }),
    expect.any(AbortSignal),
  );
});
it('retains existing process assignments when editing without sending a station grant', async () => {
  const { userResponse } = await import('../../test/users');
  const update = vi.fn().mockResolvedValue(undefined);
  renderWithProviders(
    <UserForm
      initial={{
        ...userResponse,
        role: 'PROCESS_MANAGER',
        processAssignments: [
          {
            processId: 'wash',
            processName: 'Washing',
            stationId: 'station-one',
            stationNumber: '01',
            activeOnShift: true,
            processActive: true,
            stationActive: true,
          },
        ],
      }}
      onClose={vi.fn()}
      onUpdate={update}
    />,
  );
  const select = screen.getByRole('combobox', { name: 'Assigned Processes' });
  await waitFor(() =>
    expect(select).not.toHaveAttribute('aria-disabled', 'true'),
  );
  expect(select).toHaveTextContent('Washing');
  await userEvent.click(screen.getByRole('button', { name: 'Save User' }));
  expect(update).toHaveBeenCalledWith(
    expect.objectContaining({
      processAssignments: [{ processId: 'wash', activeOnShift: true }],
    }),
    expect.any(AbortSignal),
  );
  expect(update.mock.calls[0][0]).not.toHaveProperty('stationAssignments');
});

it('supports process assignments for a custom execution role', async () => {
  vi.mocked(roles.getAccessRoleOptions).mockResolvedValue([
    {
      code: 'CUSTOM_EXEC',
      name: 'Custom Execution',
      pad_access: true,
      pad_workflow: 'PROCESS_EXECUTION',
    },
  ]);
  const { user, create } = await fillUser('Custom Execution');
  const select = screen.getByRole('combobox', { name: 'Assigned Processes' });
  await waitFor(() =>
    expect(select).not.toHaveAttribute('aria-disabled', 'true'),
  );
  await user.click(select);
  await user.click(screen.getByRole('option', { name: /Washing/ }));
  await user.keyboard('{Escape}');
  await user.click(screen.getByRole('button', { name: 'Save User' }));
  expect(create).toHaveBeenCalledWith(
    expect.objectContaining({
      role: 'CUSTOM_EXEC',
      processAssignments: [{ processId: 'wash', activeOnShift: true }],
    }),
    expect.any(AbortSignal),
  );
});
it('keeps custom preparation roles assignment-free', async () => {
  vi.mocked(roles.getAccessRoleOptions).mockResolvedValue([
    {
      code: 'CUSTOM_PREP',
      name: 'Custom Preparation',
      pad_access: true,
      pad_workflow: 'PREPARATION_DISPATCH',
    },
  ]);
  const { user, create } = await fillUser('Custom Preparation');
  expect(
    screen.queryByRole('combobox', { name: 'Assigned Processes' }),
  ).not.toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Save User' }));
  expect(create).toHaveBeenCalledWith(
    expect.objectContaining({ role: 'CUSTOM_PREP', processAssignments: [] }),
    expect.any(AbortSignal),
  );
});
