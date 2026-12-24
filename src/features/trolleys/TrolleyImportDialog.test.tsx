import { beforeEach, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '../../test/render';
import { TrolleyImportDialog } from './TrolleyImportDialog';
import * as api from './trolleyImportApi';

vi.mock('../auth/useSession', () => ({
  useSession: () => ({ profile: { id: 'test-operator' } }),
}));

vi.mock('./trolleyImportApi', async (original) => ({
  ...(await original<typeof import('./trolleyImportApi')>()),
  uploadImport: vi.fn(),
  getImport: vi.fn(),
  getImportRows: vi.fn(),
  confirmImport: vi.fn(),
  downloadImportTemplate: vi.fn(),
  downloadImportReport: vi.fn(),
}));
const ready = {
  id: 'import-1',
  filename: 'fleet.xlsx',
  mode: 'CREATE' as const,
  state: 'READY' as const,
  revision: 1,
  totalRows: 100,
  readyRows: 100,
  errorRows: 0,
  processedRows: 100,
  plannedCreated: 100,
  plannedRegistered: 0,
  plannedTagged: 0,
};
beforeEach(() => {
  sessionStorage.clear();
  vi.clearAllMocks();
  vi.mocked(api.uploadImport).mockResolvedValue(ready);
  vi.mocked(api.getImport).mockResolvedValue(ready);
  vi.mocked(api.getImportRows).mockResolvedValue({
    items: [],
    page: 0,
    size: 25,
    totalElements: 100,
  });
});
it('given a valid workbook shows a summary without loading its rows and imports only after confirmation', async () => {
  const user = userEvent.setup();
  const saved = vi.fn();
  vi.mocked(api.confirmImport).mockResolvedValue({
    ...ready,
    state: 'COMMITTED',
    created: 100,
    registered: 0,
    tagged: 0,
    unchanged: 0,
  });
  renderWithProviders(
    <TrolleyImportDialog onClose={vi.fn()} onSaved={saved} />,
  );
  await user.upload(
    screen.getByLabelText('Excel file'),
    new File(['xlsx'], 'fleet.xlsx'),
  );
  await user.click(screen.getByRole('button', { name: 'Upload and validate' }));
  expect(
    await screen.findByText('100 rows validated. Ready to import.'),
  ).toBeVisible();
  expect(api.getImportRows).not.toHaveBeenCalled();
  expect(vi.mocked(api.uploadImport).mock.calls[0][1]).toBe('CREATE');
  expect(screen.queryByText(/import-1/)).not.toBeInTheDocument();
  expect(screen.queryByRole('table')).not.toBeInTheDocument();
  expect(
    screen.queryByRole('button', { name: 'Download validation report' }),
  ).not.toBeInTheDocument();
  expect(api.confirmImport).not.toHaveBeenCalled();
  await user.click(screen.getByRole('button', { name: 'Confirm import' }));
  expect(await screen.findByText('Import completed')).toBeVisible();
  expect(api.confirmImport).toHaveBeenCalledTimes(1);
  expect(saved).toHaveBeenCalledTimes(1);
});
it('resumes a creation upload in the same tab without exposing its reference', async () => {
  const user = userEvent.setup();
  const dialog = <TrolleyImportDialog onClose={vi.fn()} onSaved={vi.fn()} />;
  const first = renderWithProviders(dialog);
  await user.upload(
    screen.getByLabelText('Excel file'),
    new File(['xlsx'], 'fleet.xlsx'),
  );
  await user.click(screen.getByRole('button', { name: 'Upload and validate' }));
  await screen.findByText('100 rows validated. Ready to import.');
  first.unmount();
  renderWithProviders(dialog);
  expect(await screen.findByText('fleet.xlsx')).toBeVisible();
  expect(screen.queryByText(/import-1/)).not.toBeInTheDocument();
  expect(api.uploadImport).toHaveBeenCalledTimes(1);
  expect(api.confirmImport).not.toHaveBeenCalled();
});

it('given erroneous rows identifies the Excel row and correction while blocking import', async () => {
  const user = userEvent.setup();
  vi.mocked(api.uploadImport).mockResolvedValue({
    ...ready,
    state: 'NEEDS_CORRECTION',
    errorRows: 1,
    readyRows: 99,
  });
  vi.mocked(api.getImportRows).mockResolvedValue({
    page: 0,
    size: 25,
    totalElements: 1,
    items: [
      {
        rowNumber: 8,
        code: 'T006',
        tagName: '',
        uid: '',
        issues: [
          {
            field: 'Trolley Code',
            code: 'TROLLEY_EXISTS',
            message: 'Trolley code already exists.',
            correction: 'Remove this row from the creation file.',
          },
        ],
      },
    ],
  });
  renderWithProviders(
    <TrolleyImportDialog onClose={vi.fn()} onSaved={vi.fn()} />,
  );
  await user.upload(
    screen.getByLabelText('Excel file'),
    new File(['xlsx'], 'fleet.xlsx'),
  );
  await user.click(screen.getByRole('button', { name: 'Upload and validate' }));
  expect(await screen.findByText('Trolley code already exists.')).toBeVisible();
  expect(
    screen.getByText('Remove this row from the creation file.'),
  ).toBeVisible();
  expect(
    within(
      screen.getByRole('table', { name: 'Import validation rows' }),
    ).getByText('8'),
  ).toBeVisible();
  expect(screen.getByRole('button', { name: 'Confirm import' })).toBeDisabled();
  expect(api.getImportRows).toHaveBeenCalledWith(
    ready.id,
    0,
    'errors',
    expect.any(AbortSignal),
  );
  expect(screen.queryByLabelText('Show rows')).not.toBeInTheDocument();
  expect(
    screen.queryByLabelText('Filter by issue code'),
  ).not.toBeInTheDocument();
  expect(screen.queryByText('TROLLEY_EXISTS')).not.toBeInTheDocument();
  expect(
    screen.getByRole('button', { name: 'Download validation report' }),
  ).toBeEnabled();
});
it('given a CSV refuses it before uploading and explains the supported format', async () => {
  const user = userEvent.setup({ applyAccept: false });
  renderWithProviders(
    <TrolleyImportDialog onClose={vi.fn()} onSaved={vi.fn()} />,
  );
  await user.upload(
    screen.getByLabelText('Excel file'),
    new File(['csv'], 'fleet.csv'),
  );
  expect(await screen.findByText(/Only Excel .xlsx/)).toBeVisible();
  expect(api.uploadImport).not.toHaveBeenCalled();
});

it('given background validation shows progress and then a valid-file summary without importing', async () => {
  const user = userEvent.setup();
  vi.mocked(api.uploadImport).mockResolvedValue({
    ...ready,
    state: 'PROCESSING',
    processedRows: 50,
    totalRows: 50,
    readyRows: 50,
  });
  renderWithProviders(
    <TrolleyImportDialog onClose={vi.fn()} onSaved={vi.fn()} />,
  );
  await user.upload(
    screen.getByLabelText('Excel file'),
    new File(['xlsx'], 'fleet.xlsx'),
  );
  await user.click(screen.getByRole('button', { name: 'Upload and validate' }));
  expect(
    await screen.findByText('Validating workbook · 50 rows processed'),
  ).toBeVisible();
  expect(
    await screen.findByText(
      '100 rows validated. Ready to import.',
      {},
      { timeout: 5000 },
    ),
  ).toBeVisible();
  expect(api.confirmImport).not.toHaveBeenCalled();
  expect(api.getImportRows).not.toHaveBeenCalled();
});

it('given a lost confirmation response checks the saved result without submitting again', async () => {
  const user = userEvent.setup(),
    saved = vi.fn();
  vi.mocked(api.confirmImport).mockRejectedValue(
    new Error('The connection was interrupted. Check import status.'),
  );
  renderWithProviders(
    <TrolleyImportDialog onClose={vi.fn()} onSaved={saved} />,
  );
  await user.upload(
    screen.getByLabelText('Excel file'),
    new File(['xlsx'], 'fleet.xlsx'),
  );
  await user.click(screen.getByRole('button', { name: 'Upload and validate' }));
  await screen.findByText('100 rows validated. Ready to import.');
  await user.click(screen.getByRole('button', { name: 'Confirm import' }));
  expect(
    await screen.findByText(
      'The connection was interrupted. Check import status.',
    ),
  ).toBeVisible();
  vi.mocked(api.getImport).mockResolvedValue({
    ...ready,
    state: 'COMMITTED',
    created: 100,
    registered: 0,
    tagged: 0,
    unchanged: 0,
  });
  await user.click(screen.getByRole('button', { name: 'Check import status' }));
  expect(await screen.findByText('Import completed')).toBeVisible();
  expect(api.confirmImport).toHaveBeenCalledTimes(1);
  expect(saved).toHaveBeenCalledTimes(1);
});

it('given a new upload offers the template and file input without lengthy rule text', () => {
  renderWithProviders(
    <TrolleyImportDialog onClose={vi.fn()} onSaved={vi.fn()} />,
  );
  expect(
    screen.getByRole('button', { name: 'Download Excel template' }),
  ).toBeEnabled();
  expect(screen.getByLabelText('Excel file')).toBeEnabled();
  expect(
    screen.queryByText(/Upload trolley codes and physical tag UIDs/),
  ).not.toBeInTheDocument();
  expect(
    screen.queryByText(/Existing trolley codes are refused/),
  ).not.toBeInTheDocument();
  expect(screen.queryByLabelText('Import reference')).not.toBeInTheDocument();
  expect(screen.getByRole('dialog', { name: 'Import Trolleys' })).toBeVisible();
  expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
});

it('given a database conflict found at confirmation shows its Excel row and blocks the whole batch', async () => {
  const user = userEvent.setup();
  const saved = vi.fn();
  vi.mocked(api.confirmImport).mockResolvedValue({
    ...ready,
    revision: 2,
    state: 'NEEDS_CORRECTION',
    readyRows: 99,
    errorRows: 1,
  });
  vi.mocked(api.getImportRows).mockResolvedValue({
    page: 0,
    size: 25,
    totalElements: 1,
    items: [
      {
        rowNumber: 8,
        code: 'T006',
        tagName: '',
        uid: '',
        issues: [
          {
            field: 'Trolley Code',
            code: 'TROLLEY_EXISTS',
            message: 'Trolley code already exists (active or inactive).',
            correction: 'Remove this row from the creation file.',
          },
        ],
      },
    ],
  });
  renderWithProviders(
    <TrolleyImportDialog onClose={vi.fn()} onSaved={saved} />,
  );
  await user.upload(
    screen.getByLabelText('Excel file'),
    new File(['xlsx'], 'fleet.xlsx'),
  );
  await user.click(screen.getByRole('button', { name: 'Upload and validate' }));
  await screen.findByText('100 rows validated. Ready to import.');
  expect(api.getImportRows).not.toHaveBeenCalled();
  await user.click(screen.getByRole('button', { name: 'Confirm import' }));
  expect(
    await screen.findByText(
      'Trolley code already exists (active or inactive).',
    ),
  ).toBeVisible();
  expect(screen.getByText('T006')).toBeVisible();
  expect(screen.getByRole('button', { name: 'Confirm import' })).toBeDisabled();
  expect(saved).not.toHaveBeenCalled();
});

it.each([
  {
    state: 'NEEDS_CORRECTION' as const,
    errorRows: 1,
    text: '1 row needs correction',
  },
  {
    state: 'FAILED' as const,
    errorRows: 0,
    text: 'Workbook validation failed.',
  },
  { state: 'EXPIRED' as const, errorRows: 0, text: 'This preview expired.' },
])(
  'closing a $state import reopens a clean form instead of resuming it',
  async ({ state, errorRows }) => {
    vi.mocked(api.uploadImport).mockResolvedValue({
      ...ready,
      state,
      errorRows,
    });
    const user = userEvent.setup(),
      close = vi.fn();
    const first = renderWithProviders(
      <TrolleyImportDialog onClose={close} onSaved={vi.fn()} />,
    );
    await user.upload(
      screen.getByLabelText('Excel file'),
      new File(['xlsx'], 'fleet.xlsx'),
    );
    await user.click(
      screen.getByRole('button', { name: 'Upload and validate' }),
    );
    await screen.findByRole('button', { name: 'Confirm import' });
    expect(
      screen.getByRole('button', { name: 'Confirm import' }),
    ).toBeDisabled();
    expect(sessionStorage.getItem('nw-trolley-create-test-operator')).toBe(
      ready.id,
    );
    await user.click(screen.getByRole('button', { name: 'Close' }));
    expect(close).toHaveBeenCalledOnce();
    expect(
      sessionStorage.getItem('nw-trolley-create-test-operator'),
    ).toBeNull();
    first.unmount();
    vi.mocked(api.getImport).mockClear();
    renderWithProviders(
      <TrolleyImportDialog onClose={vi.fn()} onSaved={vi.fn()} />,
    );
    expect(screen.getByText('No file selected')).toBeVisible();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Confirm import' }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Upload and validate' }),
    ).toBeDisabled();
    expect(api.getImport).not.toHaveBeenCalled();
  },
);

it('closing with Escape clears an import request error and its saved preview', async () => {
  const user = userEvent.setup(),
    close = vi.fn();
  vi.mocked(api.confirmImport).mockRejectedValue(
    new Error('Connection interrupted'),
  );
  const first = renderWithProviders(
    <TrolleyImportDialog onClose={close} onSaved={vi.fn()} />,
  );
  await user.upload(
    screen.getByLabelText('Excel file'),
    new File(['xlsx'], 'fleet.xlsx'),
  );
  await user.click(screen.getByRole('button', { name: 'Upload and validate' }));
  await user.click(
    await screen.findByRole('button', { name: 'Confirm import' }),
  );
  expect(await screen.findByText('Connection interrupted')).toBeVisible();
  await user.keyboard('{Escape}');
  expect(close).toHaveBeenCalledOnce();
  first.unmount();
  vi.mocked(api.getImport).mockClear();
  renderWithProviders(
    <TrolleyImportDialog onClose={vi.fn()} onSaved={vi.fn()} />,
  );
  expect(screen.getByText('No file selected')).toBeVisible();
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  expect(api.getImport).not.toHaveBeenCalled();
});
