import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, it, vi } from 'vitest';
import { renderWithProviders } from '../../test/render';
import { apiPage } from '../../test/apiPage';
import * as api from './accessRolesApi';
import { RoleForm } from './RoleForm';
import { RoleHistoryDialog } from './RoleHistoryDialog';
import { RoleManagementPage } from './RoleManagementPage';
import { preparationModules } from './padWorkflows';
import type { AccessRoleResponse } from './types';
const role: AccessRoleResponse = {
  code: 'CUSTOM_EXEC',
  name: 'Custom Execution',
  description: 'Custom Execution',
  built_in: false,
  active: true,
  pc_access: false,
  pad_access: true,
  pad_workflow: 'PROCESS_EXECUTION',
  permissions: ['READ', 'OPERATE'],
  modules: [],
};
const modules = [...preparationModules, 'reports'].map((key) => ({
  key,
  name: key,
  active: true,
  built_in: true,
  description: 'Module description',
}));
beforeEach(() => {
  vi.spyOn(api, 'getModules').mockResolvedValue(modules);
  vi.spyOn(api, 'getAccessRolesPage').mockImplementation(async (query) =>
    apiPage([role], query),
  );
});
function form(selected: string[] = [], padAccess = false) {
  const save = vi.fn().mockResolvedValue(undefined);
  renderWithProviders(
    <RoleForm
      initial={{ code: '', name: 'Factory role', modules: selected, padAccess }}
      editing={false}
      existingNames={[]}
      onSave={save}
      onClose={vi.fn()}
      onReload={vi.fn()}
    />,
  );
  return save;
}
it('clears modules for Process Execution and validates subsequent selections', async () => {
  const save = form(['reports']);
  await screen.findByRole('checkbox', { name: 'reports' });
  await userEvent.click(screen.getByRole('checkbox', { name: 'PAD access' }));
  expect(screen.queryByText('Select a PAD workflow.')).not.toBeInTheDocument();
  expect(screen.getByText('PAD workflow')).not.toHaveClass('Mui-error');
  expect(screen.getByText('Application access')).not.toHaveClass('Mui-error');
  await userEvent.click(screen.getByRole('button', { name: 'Save Role' }));
  expect(screen.getByText('Select a PAD workflow.')).toBeVisible();
  expect(save).not.toHaveBeenCalled();
  await userEvent.click(
    screen.getByRole('radio', { name: 'Process Execution' }),
  );
  expect(screen.getByRole('checkbox', { name: 'reports' })).not.toBeChecked();
  expect(
    screen.queryByText(/Process Execution requires no Portal modules/),
  ).not.toBeInTheDocument();
  expect(screen.getByText('PAD workflow')).not.toHaveClass('Mui-error');
  await userEvent.click(screen.getByRole('checkbox', { name: 'reports' }));
  expect(
    screen.getByText(/Process Execution requires no Portal modules/),
  ).toBeVisible();
  await userEvent.click(screen.getByRole('button', { name: 'Save Role' }));
  expect(save).not.toHaveBeenCalled();
  await userEvent.click(screen.getByRole('checkbox', { name: 'reports' }));
  await userEvent.click(screen.getByRole('button', { name: 'Save Role' }));
  expect(save).toHaveBeenCalledWith(
    expect.objectContaining({
      padAccess: true,
      padWorkflow: 'PROCESS_EXECUTION',
      modules: [],
    }),
    expect.any(AbortSignal),
  );
});
it('preselects the preparation modules and validates only mismatched selections', async () => {
  const save = form(['reports']);
  await screen.findByRole('checkbox', { name: 'lots' });
  await userEvent.click(screen.getByRole('checkbox', { name: 'PAD access' }));
  await userEvent.click(
    screen.getByRole('radio', { name: 'Preparation and Dispatch' }),
  );
  for (const key of preparationModules)
    expect(
      screen.getByRole('checkbox', {
        name: key === 'process' ? 'Step Configuration' : key,
      }),
    ).toBeChecked();
  expect(screen.getByRole('checkbox', { name: 'reports' })).not.toBeChecked();
  expect(
    screen.queryByText(/Preparation and Dispatch requires exactly/),
  ).not.toBeInTheDocument();
  expect(screen.getByText('PAD workflow')).not.toHaveClass('Mui-error');
  await userEvent.click(screen.getByRole('checkbox', { name: 'lots' }));
  expect(
    screen.getByText(/Preparation and Dispatch requires exactly/),
  ).toBeVisible();
  expect(screen.getByText('PAD workflow')).not.toHaveClass('Mui-error');
  await userEvent.click(screen.getByRole('button', { name: 'Save Role' }));
  expect(save).not.toHaveBeenCalled();
  await userEvent.click(screen.getByRole('checkbox', { name: 'lots' }));
  await userEvent.click(screen.getByRole('checkbox', { name: 'reports' }));
  await userEvent.click(screen.getByRole('button', { name: 'Save Role' }));
  expect(save).not.toHaveBeenCalled();
  await userEvent.click(screen.getByRole('checkbox', { name: 'reports' }));
  expect(
    screen.queryByText(/Preparation and Dispatch requires exactly/),
  ).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Save Role' }));
  expect(save).toHaveBeenCalledWith(
    expect.objectContaining({
      padAccess: true,
      padWorkflow: 'PREPARATION_DISPATCH',
      modules: expect.arrayContaining(preparationModules),
    }),
    expect.any(AbortSignal),
  );
});
it('prefills the workflow on edit and saves PAD-only roles with PC access off', async () => {
  const update = vi
    .spyOn(api, 'saveAccessRole')
    .mockResolvedValue(apiPage([role]));
  renderWithProviders(<RoleManagementPage />);
  await userEvent.click(
    await screen.findByRole('button', { name: 'Edit Custom Execution' }),
  );
  expect(
    screen.getByRole('radio', { name: 'Process Execution' }),
  ).toBeChecked();
  await screen.findByRole('checkbox', { name: 'reports' });
  await userEvent.click(screen.getByRole('button', { name: 'Save Role' }));
  await waitFor(() =>
    expect(update).toHaveBeenCalledWith(
      role.code,
      {
        modules: [],
        pcAccess: false,
        padAccess: true,
        padWorkflow: 'PROCESS_EXECUTION',
      },
      expect.any(AbortSignal),
    ),
  );
});
it('shows workflow changes in the inline role history', async () => {
  vi.spyOn(api, 'getRoleHistory').mockImplementation(async (_code, query) =>
    apiPage(
      [
        {
          id: 'workflow',
          event_type: 'UPDATE_ROLE',
          created_at: '2026-12-24T09:00:00Z',
          actor_name: 'Factory Admin',
          before: { pad_workflow: 'PROCESS_EXECUTION' },
          after: { pad_workflow: 'PREPARATION_DISPATCH' },
        },
      ],
      query,
    ),
  );
  renderWithProviders(
    <RoleHistoryDialog role={role} modules={modules} onClose={vi.fn()} />,
  );
  await userEvent.click(
    await screen.findByRole('button', { name: 'View changes' }),
  );
  expect(
    within(screen.getByRole('table', { name: 'Role changes' })).getByRole(
      'row',
      { name: 'PAD workflow Process Execution Preparation and Dispatch' },
    ),
  ).toBeVisible();
});

it('resets modules when switching between PAD workflows', async () => {
  form();
  await screen.findByRole('checkbox', { name: 'lots' });
  await userEvent.click(screen.getByRole('checkbox', { name: 'PAD access' }));
  await userEvent.click(
    screen.getByRole('radio', { name: 'Preparation and Dispatch' }),
  );
  for (const key of preparationModules)
    expect(
      screen.getByRole('checkbox', {
        name: key === 'process' ? 'Step Configuration' : key,
      }),
    ).toBeChecked();
  await userEvent.click(
    screen.getByRole('radio', { name: 'Process Execution' }),
  );
  for (const key of preparationModules)
    expect(
      screen.getByRole('checkbox', {
        name: key === 'process' ? 'Step Configuration' : key,
      }),
    ).not.toBeChecked();
  expect(
    screen.queryByText(/Process Execution requires no Portal modules/),
  ).not.toBeInTheDocument();
  await userEvent.click(
    screen.getByRole('radio', { name: 'Preparation and Dispatch' }),
  );
  for (const key of preparationModules)
    expect(
      screen.getByRole('checkbox', {
        name: key === 'process' ? 'Step Configuration' : key,
      }),
    ).toBeChecked();
  expect(
    screen.queryByText(/Preparation and Dispatch requires exactly/),
  ).not.toBeInTheDocument();
});
