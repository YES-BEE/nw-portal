import { apiPage } from '../../test/apiPage';
import { screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, expect, it, vi } from 'vitest';
import { apiClient } from '../../api/client';
import { renderWithProviders } from '../../test/render';
import { storageUnitResponse as unit } from '../../test/storages';
import { StorageConfigurationsPage } from './StorageConfigurationsPage';
beforeEach(() => {
  vi.spyOn(apiClient, 'get').mockImplementation(async (_url, config) => ({
    status: 200,
    data: apiPage([{ ...unit, occupied: true }], config?.params, 10),
  }));
});
it('shows unit tag and occupancy without an Area hierarchy or Station columns', async () => {
  renderWithProviders(
    <MemoryRouter>
      <StorageConfigurationsPage />
    </MemoryRouter>,
  );
  const row = (
    await screen.findByRole('rowheader', { name: unit.code })
  ).closest('tr')!;
  expect(within(row).getByText('Occupied')).toBeVisible();
  expect(within(row).getByText(unit.tag_name!)).toBeVisible();
  expect(
    screen.queryByRole('button', { name: 'Add Storage Area' }),
  ).not.toBeInTheDocument();
  expect(
    screen.queryByRole('columnheader', { name: /Station|Area/ }),
  ).not.toBeInTheDocument();
  expect(apiClient.get).toHaveBeenCalledWith(
    'storage-units',
    expect.anything(),
  );
});
