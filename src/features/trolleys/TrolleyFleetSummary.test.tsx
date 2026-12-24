import { expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import { renderWithProviders } from '../../test/render';
import { apiClient } from '../../api/client';
import { TrolleyFleetSummary } from './TrolleyFleetSummary';
it('given more than one page shows fleet totals and refreshes when a trolley changes', async () => {
  const get = vi.spyOn(apiClient, 'get').mockResolvedValue({
    status: 200,
    data: {
      total: 150,
      available: 120,
      occupied: 20,
      inactive: 10,
      tagged: 100,
      pendingUid: 50,
    },
  });
  const view = renderWithProviders(<TrolleyFleetSummary refresh={0} />);
  expect(await screen.findByText('150')).toBeVisible();
  expect(screen.getByText('Pending UID')).toBeVisible();
  get.mockResolvedValue({
    status: 200,
    data: {
      total: 151,
      available: 121,
      occupied: 20,
      inactive: 10,
      tagged: 100,
      pendingUid: 51,
    },
  });
  view.rerender(<TrolleyFleetSummary refresh={1} />);
  expect(await screen.findByText('151')).toBeVisible();
});
