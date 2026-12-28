import { apiPage } from '../../test/apiPage';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, it, vi } from 'vitest';
import { apiClient } from '../../api/client';
import { renderWithProviders } from '../../test/render';
import {
  dragProcessToEnd,
  mockProcessDragLayout,
} from '../../test/processDrag';
import {
  styleResponse,
  styleRouteResponse,
  styleProcessOptions,
  styleRevisionResponse,
} from '../../test/styles';
import { StyleForm } from './StyleForm';
beforeEach(() => {
  mockProcessDragLayout();
  vi.spyOn(apiClient, 'get').mockImplementation(async (url) => ({
    status: 200,
    data:
      url === 'ui/lookups'
        ? { processes: apiPage(styleProcessOptions, undefined, 20) }
        : url.endsWith('/derived-route')
          ? styleRouteResponse
          : styleResponse,
  }));
  vi.spyOn(apiClient, 'post').mockImplementation(async (url) => ({
    status: 200,
    data: url === 'styles' ? styleResponse : styleRevisionResponse,
  }));
});
function setup(styleId?: string) {
  const callbacks = { onClose: vi.fn(), onSaved: vi.fn(), onReload: vi.fn() };
  return {
    user: userEvent.setup(),
    ...callbacks,
    ...renderWithProviders(<StyleForm styleId={styleId} {...callbacks} />),
  };
}
it('creates a style using backend fields and the dragged process order', async () => {
  const { user, onSaved } = setup();
  await user.type(
    await screen.findByRole('textbox', { name: /Style Name/ }),
    ' STY-1001 ',
  );
  await user.type(
    screen.getByRole('textbox', { name: 'Description' }),
    ' Denim ',
  );
  await dragProcessToEnd(user, 'Drying');
  await dragProcessToEnd(user, 'Washing');
  await user.click(screen.getByRole('button', { name: 'Save Style' }));
  expect(apiClient.post).toHaveBeenCalledWith(
    'styles',
    {
      styleNumber: 'STY-1001',
      description: 'Denim',
      processes: [styleProcessOptions[1].id, styleProcessOptions[0].id].map(
        (processId) => ({ processId, targetDurationSeconds: null }),
      ),
      lotCount: 0,
      quantityUnit: 'KG',
    },
    expect.anything(),
  );
  expect(onSaved).toHaveBeenCalledWith(styleResponse.id);
  expect(
    screen.queryByRole('textbox', { name: /Client/ }),
  ).not.toBeInTheDocument();
});
it('hides drag/drop panels and disables save when the system has no processes', async () => {
  vi.mocked(apiClient.get).mockResolvedValue({
    status: 200,
    data: { processes: apiPage([], undefined, 20) },
  });
  setup();
  expect(await screen.findByText(/No steps are available/)).toBeVisible();
  expect(
    screen.queryByRole('region', { name: 'Scrollable production sequence' }),
  ).not.toBeInTheDocument();
  expect(
    screen.queryByRole('button', { name: /Drag / }),
  ).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Save Style' })).toBeDisabled();
});
it('creates a style with each repeated process in the selected order', async () => {
  const { user, onSaved } = setup();
  await user.type(
    await screen.findByRole('textbox', { name: /Style Name/ }),
    'STY-REPEAT',
  );
  await dragProcessToEnd(user, 'Washing');
  await dragProcessToEnd(user, 'Washing');
  await dragProcessToEnd(user, 'Drying');
  await user.click(screen.getByRole('button', { name: 'Save Style' }));
  expect(apiClient.post).toHaveBeenCalledWith(
    'styles',
    expect.objectContaining({
      processes: [
        styleProcessOptions[0].id,
        styleProcessOptions[0].id,
        styleProcessOptions[1].id,
      ].map((processId) => ({ processId, targetDurationSeconds: null })),
    }),
    expect.anything(),
  );
  expect(onSaved).toHaveBeenCalledWith(styleResponse.id);
});
it('creates a route that returns to the washing station', async () => {
  const { user, onSaved } = setup();
  await user.type(
    await screen.findByRole('textbox', { name: /Style Name/ }),
    'STY-RETURN',
  );
  await dragProcessToEnd(user, 'Washing');
  await dragProcessToEnd(user, 'Drying');
  await dragProcessToEnd(user, 'Washing');
  await user.click(screen.getByRole('button', { name: 'Save Style' }));
  expect(apiClient.post).toHaveBeenCalledWith(
    'styles',
    expect.objectContaining({
      processes: [
        styleProcessOptions[0].id,
        styleProcessOptions[1].id,
        styleProcessOptions[0].id,
      ].map((processId) => ({ processId, targetDurationSeconds: null })),
    }),
    expect.anything(),
  );
  expect(onSaved).toHaveBeenCalledWith(styleResponse.id);
});
it('requires a selected process and displays backend validation failures', async () => {
  vi.mocked(apiClient.post).mockResolvedValue({
    status: 400,
    data: {
      code: 'INVALID_ARGUMENT',
      detail: 'Process is inactive',
    },
  });
  const { user, onSaved } = setup();
  await user.type(
    await screen.findByRole('textbox', { name: /Style Name/ }),
    'STY-1001',
  );
  await user.click(screen.getByRole('button', { name: 'Save Style' }));
  expect(apiClient.post).not.toHaveBeenCalled();
  await dragProcessToEnd(user, 'Washing');
  await dragProcessToEnd(user, 'Washing');
  await user.click(screen.getByRole('button', { name: 'Save Style' }));
  expect(await screen.findByText('Process is inactive')).toBeVisible();
  expect(apiClient.post).toHaveBeenCalledWith(
    'styles',
    expect.objectContaining({
      processes: [styleProcessOptions[0].id, styleProcessOptions[0].id].map(
        (processId) => ({ processId, targetDurationSeconds: null }),
      ),
    }),
    expect.anything(),
  );
  expect(onSaved).not.toHaveBeenCalled();
});
it('loads fresh edit data, requires a revision reason and saves using the chosen revision scope', async () => {
  vi.mocked(apiClient.get).mockImplementation(async (url) => ({
    status: 200,
    data:
      url === 'ui/lookups'
        ? { processes: apiPage(styleProcessOptions, undefined, 20) }
        : url.endsWith('/derived-route')
          ? styleRouteResponse
          : { ...styleResponse, status: 'RELEASED' },
  }));
  const { user, onSaved } = setup(styleResponse.id);
  const number = await screen.findByRole('textbox', { name: /Style Name/ });
  expect(number).toHaveValue(styleResponse.style_number);
  expect(number).toHaveAttribute('readonly');
  await user.click(screen.getByRole('button', { name: 'Save Style' }));
  expect(screen.getByText('Enter a reason for this change.')).toBeVisible();
  await user.clear(screen.getByRole('textbox', { name: 'Description' }));
  await user.type(
    screen.getByRole('textbox', { name: 'Description' }),
    'Revised description',
  );
  await user.type(
    screen.getByRole('textbox', { name: /Reason for change/ }),
    'Improve route',
  );
  await user.click(screen.getByRole('combobox', { name: 'Apply revision to' }));
  await user.click(screen.getByRole('option', { name: 'In-progress lots' }));
  vi.mocked(apiClient.post).mockResolvedValue({
    status: 200,
    data: { ...styleRevisionResponse, scope: 'ALL_IN_PROGRESS' },
  });
  await user.click(screen.getByRole('button', { name: 'Save Style' }));
  expect(apiClient.post).toHaveBeenCalledWith(
    `styles/${styleResponse.id}/revisions/in-progress`,
    {
      description: 'Revised description',
      processes: [styleProcessOptions[0].id].map((processId) => ({
        processId,
        targetDurationSeconds: null,
      })),
      reason: 'Improve route',
    },
    expect.anything(),
  );
  expect(onSaved).toHaveBeenCalledOnce();
});
it('preserves entered fields and process order when the backend rejects a route', async () => {
  vi.mocked(apiClient.post).mockResolvedValue({
    status: 409,
    data: {
      code: 'STYLE_IMMUTABLE',
      detail: 'Style is no longer editable',
    },
  });
  const { user, onSaved } = setup();
  await user.type(
    await screen.findByRole('textbox', { name: /Style Name/ }),
    'STY-1001',
  );
  await dragProcessToEnd(user, 'Washing');
  await user.click(screen.getByRole('button', { name: 'Save Style' }));
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Style is no longer editable',
  );
  expect(screen.getByRole('alert')).not.toHaveTextContent('HTTP');
  expect(screen.getByRole('textbox', { name: /Style Name/ })).toHaveValue(
    'STY-1001',
  );
  expect(
    within(screen.getByRole('region', { name: 'Step 1' })).getByText('Washing'),
  ).toBeVisible();
  expect(onSaved).not.toHaveBeenCalled();
});
it('blocks duplicate saves and aborts a pending create when unmounted', async () => {
  let resolve!: (value: { status: number; data: unknown }) => void;
  vi.mocked(apiClient.post).mockReturnValue(
    new Promise((done) => {
      resolve = done;
    }),
  );
  const { user, unmount, onSaved } = setup();
  await user.type(
    await screen.findByRole('textbox', { name: /Style Name/ }),
    'STY-1001',
  );
  await dragProcessToEnd(user, 'Washing');
  await user.click(screen.getByRole('button', { name: 'Save Style' }));
  expect(screen.getByRole('button', { name: 'Saving...' })).toBeDisabled();
  expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled();
  expect(apiClient.post).toHaveBeenCalledOnce();
  const signal = vi.mocked(apiClient.post).mock.calls[0][2]?.signal;
  unmount();
  expect(signal?.aborted).toBe(true);
  await act(async () => resolve({ status: 200, data: styleResponse }));
  expect(onSaved).not.toHaveBeenCalled();
});
it('retries failed process lookups instead of showing an empty drag/drop area', async () => {
  vi.mocked(apiClient.get).mockResolvedValueOnce({
    status: 503,
    data: { detail: 'Process lookup unavailable' },
  });
  const { user } = setup();
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Process lookup unavailable',
  );
  expect(screen.getByRole('button', { name: 'Save Style' })).toBeDisabled();
  await user.click(screen.getByRole('button', { name: 'Try again' }));
  await waitFor(() =>
    expect(screen.getByRole('button', { name: 'Save Style' })).toBeEnabled(),
  );
});
it('updates draft description, planned lots, quantity and process entries without a revision reason', async () => {
  const put = vi
    .spyOn(apiClient, 'put')
    .mockResolvedValue({ status: 200, data: styleResponse });
  const { user, onSaved } = setup(styleResponse.id);
  await screen.findByRole('textbox', { name: /Style Name/ });
  const description = screen.getByRole('textbox', { name: 'Description' });
  expect(description).not.toHaveAttribute('readonly');
  expect(
    screen.queryByRole('textbox', { name: /Reason for change/ }),
  ).not.toBeInTheDocument();
  await user.clear(description);
  await user.type(description, 'Updated draft');
  await user.click(screen.getByRole('combobox', { name: 'Quantity unit' }));
  await user.click(screen.getByRole('option', { name: 'kg' }));
  await user.type(
    screen.getByRole('spinbutton', { name: 'Total incoming quantity' }),
    '600',
  );
  const target = screen.getByRole('spinbutton', { name: 'Target lot size' });
  await user.clear(target);
  await user.type(target, '120');
  await user.click(screen.getByRole('button', { name: 'Save Style' }));
  expect(put).toHaveBeenCalledWith(
    `styles/${styleResponse.id}`,
    {
      description: 'Updated draft',
      processes: [styleProcessOptions[0].id].map((processId) => ({
        processId,
        targetDurationSeconds: null,
      })),
      lotCount: 5,
      quantity: null,
      quantityUnit: 'KG',
      allocation: {
        quantityUnit: 'KG',
        totalQuantity: 600,
        targetLotSize: 120,
        mode: 'FULL_REMAINDER',
      },
    },
    expect.anything(),
  );
  expect(apiClient.post).not.toHaveBeenCalled();
  expect(onSaved).toHaveBeenCalledWith(styleResponse.id);
});
it('validates optional per-lot quantity and sends it in the selected revision scope', async () => {
  vi.mocked(apiClient.get).mockImplementation(async (url) => ({
    status: 200,
    data:
      url === 'ui/lookups'
        ? { processes: apiPage(styleProcessOptions, undefined, 20) }
        : url.endsWith('/derived-route')
          ? styleRouteResponse
          : { ...styleResponse, status: 'IN_PRODUCTION' },
  }));
  const { user, onSaved } = setup(styleResponse.id);
  await user.type(
    await screen.findByRole('textbox', { name: /Reason for change/ }),
    'Adjust garment count',
  );
  const quantity = screen.getByRole('spinbutton', {
    name: 'Quantity per affected lot',
  });
  await user.type(quantity, '0');
  await user.click(screen.getByRole('button', { name: 'Save Style' }));
  expect(apiClient.post).not.toHaveBeenCalled();
  expect(
    screen.getByText(
      /Enter a whole number between 1 and 2147483647, or leave blank/,
    ),
  ).toBeVisible();
  await user.clear(quantity);
  await user.type(quantity, '150');
  vi.mocked(apiClient.post).mockResolvedValueOnce({
    status: 400,
    data: {
      code: 'VALIDATION_FAILED',
      detail: 'Invalid quantity',
      fieldErrors: { quantity: 'Review lot quantity' },
    },
  });
  await user.click(screen.getByRole('button', { name: 'Save Style' }));
  expect(await screen.findByText('Review lot quantity')).toBeVisible();
  expect(quantity).toHaveValue(150);
  expect(onSaved).not.toHaveBeenCalled();
  await user.click(screen.getByRole('button', { name: 'Save Style' }));
  expect(apiClient.post).toHaveBeenLastCalledWith(
    `styles/${styleResponse.id}/revisions/unstarted`,
    {
      description: styleResponse.description,
      processes: [styleProcessOptions[0].id].map((processId) => ({
        processId,
        targetDurationSeconds: null,
      })),
      reason: 'Adjust garment count',
      quantity: 150,
    },
    expect.anything(),
  );
  expect(onSaved).toHaveBeenCalledWith(styleResponse.id);
});
it('retains the draft process sequence when the backend reports a concurrent release', async () => {
  vi.spyOn(apiClient, 'put').mockResolvedValue({
    status: 409,
    data: {
      code: 'STYLE_IMMUTABLE',
      detail: 'Processes cannot change after Style release',
    },
  });
  const { user, onSaved } = setup(styleResponse.id);
  await screen.findByRole('textbox', { name: /Style Name/ });
  await user.click(screen.getByRole('button', { name: 'Save Style' }));
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Processes cannot change after Style release',
  );
  expect(screen.getByRole('alert')).not.toHaveTextContent('409');
  expect(
    within(screen.getByRole('region', { name: 'Step 1' })).getByText('Washing'),
  ).toBeVisible();
  expect(onSaved).not.toHaveBeenCalled();
});
it('saves the calculator allocation and rejects more than 1000 lots', async () => {
  const { user, onSaved } = setup();
  await user.type(
    await screen.findByRole('textbox', { name: /Style Name/ }),
    'PLANNED-01',
  );
  await dragProcessToEnd(user, 'Washing');
  const total = screen.getByRole('spinbutton', {
    name: 'Total incoming quantity',
  });
  await user.type(
    screen.getByRole('spinbutton', { name: 'Target lot size' }),
    '100',
  );
  await user.type(total, '100001');
  await user.click(screen.getByRole('button', { name: 'Save Style' }));
  expect(apiClient.post).not.toHaveBeenCalled();
  await user.clear(total);
  await user.type(total, '500');
  await user.click(screen.getByRole('button', { name: 'Save Style' }));
  expect(apiClient.post).toHaveBeenCalledWith(
    'styles',
    {
      styleNumber: 'PLANNED-01',
      description: '',
      processes: [styleProcessOptions[0].id].map((processId) => ({
        processId,
        targetDurationSeconds: null,
      })),
      lotCount: 5,
      quantityUnit: 'KG',
      allocation: {
        quantityUnit: 'KG',
        totalQuantity: 500,
        targetLotSize: 100,
        mode: 'FULL_REMAINDER',
      },
    },
    expect.anything(),
  );
  expect(onSaved).toHaveBeenCalledWith(styleResponse.id);
});

it('stores an independent target for each repeated process occurrence', async () => {
  const { user, onSaved } = setup();
  await user.type(
    await screen.findByRole('textbox', { name: /Style Name/ }),
    'TIMED-STYLE',
  );
  await dragProcessToEnd(user, 'Washing');
  await dragProcessToEnd(user, 'Washing');
  const hours = screen.getAllByRole('spinbutton', {
    name: /Target duration Hours/,
  });
  const seconds = screen.getAllByRole('spinbutton', {
    name: /Target duration Seconds/,
  });
  const minutes = screen.getAllByRole('spinbutton', {
    name: /Target duration Minutes/,
  });
  await user.type(hours[0], '1');
  await user.type(minutes[0], '2');
  await user.type(seconds[0], '20');
  await user.type(hours[1], '2');
  await user.type(minutes[1], '3');
  await user.type(seconds[1], '35');
  await user.click(screen.getByRole('button', { name: 'Save Style' }));
  expect(apiClient.post).toHaveBeenCalledWith(
    'styles',
    expect.objectContaining({
      processes: [
        { processId: styleProcessOptions[0].id, targetDurationSeconds: 3740 },
        { processId: styleProcessOptions[0].id, targetDurationSeconds: 7415 },
      ],
    }),
    expect.anything(),
  );
  expect(onSaved).toHaveBeenCalledOnce();
});
it('rejects an invalid step duration before saving a style', async () => {
  const { user } = setup();
  await user.type(
    await screen.findByRole('textbox', { name: /Style Name/ }),
    'INVALID-TARGET',
  );
  await dragProcessToEnd(user, 'Washing');
  await user.type(
    screen.getByRole('spinbutton', { name: /Target duration Seconds/ }),
    '0',
  );
  await user.click(screen.getByRole('button', { name: 'Save Style' }));
  expect(
    await screen.findByText(
      'Enter whole hours, minutes and seconds (minutes/seconds: 0–59), with a total of at least 1 second and no more than 2147483647 seconds.',
    ),
  ).toBeVisible();
  expect(apiClient.post).not.toHaveBeenCalled();
});
it('loads saved per-step targets and sends the same values when revising', async () => {
  vi.mocked(apiClient.get).mockImplementation(async (url) => ({
    status: 200,
    data:
      url === 'ui/lookups'
        ? { processes: apiPage(styleProcessOptions, undefined, 20) }
        : url.endsWith('/derived-route')
          ? styleRouteResponse.map((entry) => ({
              ...entry,
              processes: entry.processes.map((process) => ({
                ...process,
                targetDurationSeconds: 125,
              })),
            }))
          : { ...styleResponse, status: 'IN_PRODUCTION' },
  }));
  const { user } = setup(styleResponse.id);
  expect(
    await screen.findByRole('spinbutton', { name: /Target duration Seconds/ }),
  ).toHaveValue(5);
  expect(
    screen.getByRole('spinbutton', { name: /Target duration Minutes/ }),
  ).toHaveValue(2);
  expect(
    screen.getByRole('spinbutton', { name: /Target duration Hours/ }),
  ).toHaveValue(0);
  await user.type(
    screen.getByRole('textbox', { name: /Reason/ }),
    'Confirm target',
  );
  await user.click(screen.getByRole('button', { name: 'Save Style' }));
  expect(apiClient.post).toHaveBeenCalledWith(
    expect.stringContaining('/revisions/'),
    expect.objectContaining({
      processes: [
        { processId: styleProcessOptions[0].id, targetDurationSeconds: 125 },
      ],
    }),
    expect.anything(),
  );
});

it('loads hours, minutes and seconds for a draft, edits them, and submits total seconds', async () => {
  vi.mocked(apiClient.get).mockImplementation(async (url) => ({
    status: 200,
    data:
      url === 'ui/lookups'
        ? { processes: apiPage(styleProcessOptions, undefined, 20) }
        : url.endsWith('/derived-route')
          ? styleRouteResponse.map((entry) => ({
              ...entry,
              processes: entry.processes.map((process) => ({
                ...process,
                targetDurationSeconds: 3605,
              })),
            }))
          : { ...styleResponse, status: 'DRAFT' },
  }));
  const put = vi.spyOn(apiClient, 'put').mockResolvedValue({
    status: 200,
    data: { ...styleResponse, status: 'DRAFT' },
  });
  const { user } = setup(styleResponse.id);
  const hours = await screen.findByRole('spinbutton', {
    name: /Target duration Hours/,
  });
  const seconds = screen.getByRole('spinbutton', {
    name: /Target duration Seconds/,
  });
  const minutes = screen.getByRole('spinbutton', {
    name: /Target duration Minutes/,
  });
  expect(hours).toHaveValue(1);
  expect(minutes).toHaveValue(0);
  expect(seconds).toHaveValue(5);
  await user.clear(hours);
  await user.type(hours, '2');
  await user.clear(minutes);
  await user.type(minutes, '15');
  await user.clear(seconds);
  await user.type(seconds, '30');
  await user.click(screen.getByRole('button', { name: 'Save Style' }));
  expect(put).toHaveBeenCalledWith(
    `styles/${styleResponse.id}`,
    expect.objectContaining({
      processes: [
        { processId: styleProcessOptions[0].id, targetDurationSeconds: 8130 },
      ],
    }),
    expect.anything(),
  );
});

it('clears an optional target when all three fields are emptied', async () => {
  vi.mocked(apiClient.get).mockImplementation(async (url) => ({
    status: 200,
    data:
      url === 'ui/lookups'
        ? { processes: apiPage(styleProcessOptions, undefined, 20) }
        : url.endsWith('/derived-route')
          ? styleRouteResponse.map((entry) => ({
              ...entry,
              processes: entry.processes.map((process) => ({
                ...process,
                targetDurationSeconds: 3605,
              })),
            }))
          : { ...styleResponse, status: 'DRAFT' },
  }));
  const put = vi.spyOn(apiClient, 'put').mockResolvedValue({
    status: 200,
    data: { ...styleResponse, status: 'DRAFT' },
  });
  const { user } = setup(styleResponse.id);
  await user.clear(
    await screen.findByRole('spinbutton', { name: /Target duration Hours/ }),
  );
  await user.clear(
    screen.getByRole('spinbutton', { name: /Target duration Minutes/ }),
  );
  await user.clear(
    screen.getByRole('spinbutton', { name: /Target duration Seconds/ }),
  );
  await user.click(screen.getByRole('button', { name: 'Save Style' }));
  expect(put).toHaveBeenCalledWith(
    `styles/${styleResponse.id}`,
    expect.objectContaining({
      processes: [
        { processId: styleProcessOptions[0].id, targetDurationSeconds: null },
      ],
    }),
    expect.anything(),
  );
});

it.each(['Minutes', 'Seconds'])(
  'shows invalid %s immediately, blocks saving and accepts a correction',
  async (unit) => {
    const { user, onSaved } = setup();
    await user.type(
      await screen.findByRole('textbox', { name: /Style Name/ }),
      'VALIDATE-TARGET',
    );
    await dragProcessToEnd(user, 'Washing');
    const input = screen.getByRole('spinbutton', {
      name: new RegExp(`Target duration ${unit}`),
    });
    await user.type(input, '60');
    expect(
      screen.getByText(`${unit} must be a whole number from 0 to 59.`),
    ).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Save Style' }));
    expect(apiClient.post).not.toHaveBeenCalled();
    await user.clear(input);
    await user.type(input, '30');
    await user.click(screen.getByRole('button', { name: 'Save Style' }));
    expect(apiClient.post).toHaveBeenCalledWith(
      'styles',
      expect.objectContaining({
        processes: [
          {
            processId: styleProcessOptions[0].id,
            targetDurationSeconds: unit === 'Minutes' ? 1800 : 30,
          },
        ],
      }),
      expect.anything(),
    );
    expect(onSaved).toHaveBeenCalledOnce();
  },
);
