import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, it, vi } from 'vitest';
import { renderWithProviders } from '../../test/render';
import { apiPage } from '../../test/apiPage';
import * as api from './accessRolesApi';
import { RoleManagementPage } from './RoleManagementPage';
import { RoleHistoryDialog } from './RoleHistoryDialog';
import { RoleForm } from './RoleForm';
import type { AccessRoleResponse } from './types';
const role: AccessRoleResponse = {
  code: 'CUSTOM_AUDITOR',
  name: 'Auditor',
  description: 'Auditor',
  built_in: false,
  active: true,
  pc_access: true,
  pad_access: false,
  permissions: ['READ'],
  modules: ['dashboard'],
};
const modules = [
  {
    key: 'dashboard',
    name: 'Dashboard',
    description: 'View production summaries only.',
    built_in: true,
    active: true,
  },
  {
    key: 'reports',
    name: 'Reports',
    description: 'View and export reports.',
    built_in: true,
    active: true,
  },
];
beforeEach(() => {
  vi.spyOn(api, 'getModules').mockResolvedValue(modules);
  vi.spyOn(api, 'getAccessRolesPage').mockImplementation(async (query) =>
    apiPage([role], query),
  );
  vi.spyOn(api, 'getRoleHistory').mockImplementation(async (_code, query) =>
    apiPage(
      [
        {
          id: 'event',
          event_type: 'UPDATE_ROLE',
          created_at: '2026-12-24T09:00:00Z',
          actor_name: 'Factory Admin',
          before: {
            modules: ['dashboard'],
            moduleNames: { dashboard: 'Original dashboard name' },
            pc_access: true,
            pad_access: false,
          },
          after: {
            modules: ['reports'],
            moduleNames: { reports: 'Reports' },
            pc_access: true,
            pad_access: false,
          },
        },
      ],
      query,
    ),
  );
});
it('explains module actions and allows custom roles to opt into PAD', async () => {
  const save = vi.fn().mockResolvedValue(undefined);
  renderWithProviders(
    <RoleForm
      initial={{
        code: '',
        name: 'Audit',
        modules: ['dashboard'],
        padAccess: false,
      }}
      editing={false}
      existingNames={[]}
      onSave={save}
      onClose={vi.fn()}
      onReload={vi.fn()}
    />,
  );
  expect(
    await screen.findByText('View production summaries only.'),
  ).toBeVisible();
  const pad = screen.getByRole('checkbox', { name: 'PAD access' });
  expect(pad).toBeEnabled();
  expect(pad).not.toBeChecked();
  await userEvent.click(screen.getByRole('button', { name: 'Save Role' }));
  expect(save).toHaveBeenCalledWith(
    expect.objectContaining({ padAccess: false, modules: ['dashboard'] }),
    expect.any(AbortSignal),
  );
});
it('shows historical module names inline in the single history dialog', async () => {
  renderWithProviders(
    <RoleHistoryDialog role={role} modules={modules} onClose={vi.fn()} />,
  );
  expect(await screen.findByText('Factory Admin')).toBeVisible();
  await userEvent.click(screen.getByRole('button', { name: 'View changes' }));
  expect(screen.getAllByRole('dialog')).toHaveLength(1);
  const changes = within(screen.getByRole('table', { name: 'Role changes' }));
  expect(
    changes.getByRole('row', {
      name: 'Modules Original dashboard name Reports',
    }),
  ).toBeVisible();
  expect(changes.queryByRole('textbox')).not.toBeInTheDocument();
  const collapse = screen.getByRole('button', { name: 'Hide changes' });
  expect(collapse).toHaveAttribute('aria-expanded', 'true');
  await userEvent.click(collapse);
  expect(
    screen.queryByRole('table', { name: 'Role changes' }),
  ).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'View changes' })).toHaveAttribute(
    'aria-expanded',
    'false',
  );
  expect(
    screen.getByRole('dialog', { name: 'Role history - Auditor' }),
  ).toBeVisible();
});
it('lists active roles without a deleted-role filter', async () => {
  renderWithProviders(<RoleManagementPage />);
  await screen.findByRole('rowheader', { name: 'Auditor' });
  expect(
    screen.queryByRole('checkbox', { name: 'Include deleted roles' }),
  ).not.toBeInTheDocument();
  for (const [query] of vi.mocked(api.getAccessRolesPage).mock.calls) {
    expect(query).not.toHaveProperty('includeInactive');
  }
});
it('explains protected built-in deletion before any delete request', async () => {
  vi.mocked(api.getAccessRolesPage).mockImplementation(async (query) =>
    apiPage(
      [{ ...role, code: 'ADMIN_IT', name: 'IT Admin', built_in: true }],
      query,
    ),
  );
  renderWithProviders(<RoleManagementPage />);
  expect(
    await screen.findByRole('button', { name: 'Delete IT Admin' }),
  ).toBeDisabled();
  expect(
    screen.getByText(/Only unused custom roles can be deleted/),
  ).toBeVisible();
});

it('expands only one event at a time', async () => {
  vi.mocked(api.getRoleHistory).mockImplementation(async (_code, query) =>
    apiPage(
      [
        {
          id: 'first',
          event_type: 'UPDATE_ROLE',
          created_at: '2026-12-24T09:00:00Z',
          actor_name: 'First Admin',
          before: { pad_access: true },
          after: { pad_access: false },
        },
        {
          id: 'second',
          event_type: 'UPDATE_ROLE',
          created_at: '2026-12-23T09:00:00Z',
          actor_name: 'Second Admin',
          before: { pc_access: false },
          after: { pc_access: true },
        },
      ],
      query,
    ),
  );
  renderWithProviders(
    <RoleHistoryDialog role={role} modules={modules} onClose={vi.fn()} />,
  );
  const first = (await screen.findByText('First Admin')).closest('tr')!;
  const second = screen.getByText('Second Admin').closest('tr')!;
  await userEvent.click(
    within(first).getByRole('button', { name: 'View changes' }),
  );
  expect(
    within(screen.getByRole('table', { name: 'Role changes' })).getByRole(
      'row',
      { name: 'PAD access Yes No' },
    ),
  ).toBeVisible();
  await userEvent.click(
    within(second).getByRole('button', { name: 'View changes' }),
  );
  expect(screen.getAllByRole('table', { name: 'Role changes' })).toHaveLength(
    1,
  );
  expect(
    within(screen.getByRole('table', { name: 'Role changes' })).getByRole(
      'row',
      { name: 'Portal access No Yes' },
    ),
  ).toBeVisible();
  expect(
    within(first).getByRole('button', { name: 'View changes' }),
  ).toHaveAttribute('aria-expanded', 'false');
  expect(screen.getAllByRole('dialog')).toHaveLength(1);
});
