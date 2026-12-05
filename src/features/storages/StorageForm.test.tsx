import { apiPage } from '../../test/apiPage';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, it, vi } from 'vitest';
import { apiClient } from '../../api/client';
import { renderWithProviders } from '../../test/render';
import { storageUnitResponse as unit, storageTags } from '../../test/storages';
import { StorageForm } from './StorageForm';
beforeEach(() => {
  vi.spyOn(apiClient, 'get').mockImplementation(async (url) => ({
    status: 200,
    data:
      url === 'ui/lookups'
        ? { tags: apiPage(storageTags, undefined, 20) }
        : unit,
  }));
  vi.spyOn(apiClient, 'post').mockResolvedValue({ status: 200, data: unit });
  vi.spyOn(apiClient, 'put').mockResolvedValue({ status: 200, data: unit });
});
function setup(storageId?: string) {
  const callbacks = { onClose: vi.fn(), onSaved: vi.fn(), onReload: vi.fn() };
  renderWithProviders(<StorageForm storageId={storageId} {...callbacks} />);
  return { user: userEvent.setup(), ...callbacks };
}
it('requires exactly one tag and creates a standalone unit', async () => {
  const { user, onSaved } = setup();
  const save = screen.getByRole('button', { name: 'Save Storage Unit' });
  await waitFor(() => expect(save).toBeEnabled());
  expect(
    screen.queryByRole('combobox', { name: /Storage Area/ }),
  ).not.toBeInTheDocument();
  expect(screen.queryByLabelText(/Station/)).not.toBeInTheDocument();
  await user.click(save);
  expect(apiClient.post).not.toHaveBeenCalled();
  expect(screen.getByText('Select an NFC tag for this storage.')).toBeVisible();
  await user.type(
    screen.getByRole('textbox', { name: /Storage Unit Code/ }),
    'SU-001',
  );
  await user.type(
    screen.getByRole('textbox', { name: /Storage Unit Name/ }),
    'Rack 1',
  );
  await user.click(screen.getByRole('combobox', { name: /NFC Tag/ }));
  await user.click(
    screen.getByRole('option', { name: 'Available Storage Tag' }),
  );
  await user.click(save);
  await waitFor(() => expect(onSaved).toHaveBeenCalledOnce());
  expect(apiClient.post).toHaveBeenCalledWith(
    'storage-units',
    { code: 'SU-001', name: 'Rack 1', tagId: 'free-tag' },
    expect.anything(),
  );
});
it('preserves the current tag when editing an occupied unit', async () => {
  vi.mocked(apiClient.get).mockImplementation(async (url) => ({
    status: 200,
    data:
      url === 'ui/lookups'
        ? { tags: apiPage(storageTags, undefined, 20) }
        : { ...unit, occupied: true },
  }));
  const { user, onSaved } = setup(unit.id);
  await waitFor(() =>
    expect(
      screen.getByRole('button', { name: 'Save Storage Unit' }),
    ).toBeEnabled(),
  );
  expect(screen.getByRole('combobox', { name: /NFC Tag/ })).toHaveAttribute(
    'aria-disabled',
    'true',
  );
  await user.click(screen.getByRole('button', { name: 'Save Storage Unit' }));
  await waitFor(() => expect(onSaved).toHaveBeenCalledOnce());
  expect(apiClient.put).toHaveBeenCalledWith(
    'storage-units/unit-1',
    expect.objectContaining({ tagId: 'current-tag' }),
    expect.anything(),
  );
});
it('blocks creation when no tag is available', async () => {
  vi.mocked(apiClient.get).mockResolvedValue({
    status: 200,
    data: { tags: apiPage([], undefined, 20) },
  });
  setup();
  await screen.findByRole('combobox', { name: /NFC Tag/ });
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  expect(
    screen.getByRole('button', { name: 'Save Storage Unit' }),
  ).toBeDisabled();
});
