import { apiPage } from '../../test/apiPage';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { beforeEach, expect, it, vi } from 'vitest';
import { apiClient } from '../../api/client';
import { renderWithProviders } from '../../test/render';
import {
  styleResponse,
  styleRouteResponse,
  styleProcessOptions,
  returningStyleRouteResponse,
} from '../../test/styles';
import { StyleDetailsPage } from './StyleDetailsPage';
import type { StyleMode } from './types';
beforeEach(() => {
  vi.spyOn(apiClient, 'get').mockImplementation(async (url) => ({
    status: 200,
    data:
      url === 'ui/lookups'
        ? { processes: apiPage(styleProcessOptions, undefined, 20) }
        : url.endsWith('/derived-route')
          ? styleRouteResponse
          : url.endsWith('/revisions')
            ? apiPage([], undefined, 10)
            : styleResponse,
  }));
});
function setup(mode: StyleMode = 'management') {
  renderWithProviders(
    <MemoryRouter
      initialEntries={[
        `/${mode === 'own' ? 'new-style' : 'styles'}/${styleResponse.id}`,
      ]}
    >
      <Routes>
        <Route
          path="/styles/:styleId"
          element={<StyleDetailsPage mode={mode} />}
        />
        <Route
          path="/new-style/:styleId"
          element={<StyleDetailsPage mode={mode} />}
        />
      </Routes>
    </MemoryRouter>,
  );
  return userEvent.setup();
}
it.each(['management', 'own'] as const)(
  'loads backend detail and derived route for %s',
  async (mode) => {
    setup(mode);
    expect(
      await screen.findByRole('heading', { level: 1, name: 'STY-1001' }),
    ).toBeVisible();
    expect(screen.getByText('Denim wash style')).toBeVisible();
    expect(
      within(
        screen.getByRole('region', { name: 'Ordered lot step route' }),
      ).getByText('Washing'),
    ).toBeVisible();
    expect(screen.queryByText(styleResponse.id)).not.toBeInTheDocument();
    expect(apiClient.get).toHaveBeenCalledWith(
      `styles/${styleResponse.id}/derived-route`,
      expect.anything(),
    );
    expect(apiClient.get).not.toHaveBeenCalledWith(
      expect.stringContaining('/lots'),
      expect.anything(),
    );
    if (mode === 'management') {
      expect(await screen.findByText('No revisions recorded.')).toBeVisible();
    } else {
      expect(apiClient.get).not.toHaveBeenCalledWith(
        expect.stringContaining('/revisions'),
        expect.anything(),
      );
    }
  },
);
it.each(['management', 'own'] as const)(
  'shows every process occurrence when viewing a returning route for %s',
  async (mode) => {
    vi.mocked(apiClient.get).mockImplementation(async (url) => ({
      status: 200,
      data:
        url === 'ui/lookups'
          ? { processes: apiPage(styleProcessOptions, undefined, 20) }
          : url.endsWith('/derived-route')
            ? returningStyleRouteResponse
            : url.endsWith('/revisions')
              ? apiPage([], undefined, 10)
              : styleResponse,
    }));
    setup(mode);
    const processRoute = within(
      await screen.findByRole('region', { name: 'Ordered lot step route' }),
    );
    expect(processRoute.getAllByText('Washing')).toHaveLength(2);
    expect(processRoute.getByText('Drying')).toBeVisible();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  },
);
it('uses the process code if a route process is absent from current lookup choices', async () => {
  vi.mocked(apiClient.get).mockImplementation(async (url) => ({
    status: 200,
    data:
      url === 'ui/lookups'
        ? { processes: apiPage([], undefined, 20) }
        : url.endsWith('/derived-route')
          ? styleRouteResponse
          : styleResponse,
  }));
  setup();
  expect(await screen.findByText('WASH')).toBeVisible();
  expect(screen.queryByText(styleProcessOptions[0].id)).not.toBeInTheDocument();
});
it('shows an informative empty route message for a draft without selected processes', async () => {
  vi.mocked(apiClient.get).mockImplementation(async (url) => ({
    status: url.endsWith('/derived-route') ? 409 : 200,
    data:
      url === 'ui/lookups'
        ? { processes: apiPage([], undefined, 20) }
        : url.endsWith('/derived-route')
          ? {
              code: 'STYLE_PROCESS_REQUIRED',
              detail: 'At least one Process is required',
            }
          : styleResponse,
  }));
  setup();
  expect(
    await screen.findByText('No step route is configured for this style.'),
  ).toBeVisible();
  expect(
    screen.getByRole('heading', { level: 1, name: 'STY-1001' }),
  ).toBeVisible();
});
it.each([403, 404])(
  'shows backend error %s without leaking local style details',
  async (status) => {
    vi.mocked(apiClient.get).mockResolvedValue({
      status,
      data: { detail: 'Style is outside your access' },
    });
    setup();
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Style is outside your access',
    );
    expect(screen.queryByText('Denim wash style')).not.toBeInTheDocument();
    expect(screen.getByRole('alert')).not.toHaveTextContent('HTTP');
  },
);
it('retries failed style loads', async () => {
  vi.mocked(apiClient.get).mockResolvedValueOnce({
    status: 503,
    data: { detail: 'Maintenance in progress' },
  });
  const user = setup();
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Maintenance in progress',
  );
  await user.click(screen.getByRole('button', { name: 'Try again' }));
  expect(
    await screen.findByRole('heading', { level: 1, name: 'STY-1001' }),
  ).toBeVisible();
});

const allocation = {
  quantityUnit: 'KG',
  totalQuantity: 550.25,
  targetLotSize: 100,
  mode: 'FULL_REMAINDER',
};

it.each([
  {
    name: 'saved allocation',
    plan: allocation,
    count: 6,
    perLot: 100,
    unit: 'KG',
    expected: '550.25 kg',
  },
  {
    name: 'JSON allocation',
    plan: JSON.stringify(allocation),
    count: 6,
    perLot: 100,
    unit: 'KG',
    expected: '550.25 kg',
  },
  {
    name: 'wrapped allocation',
    plan: { value: JSON.stringify(allocation) },
    count: 6,
    perLot: 100,
    unit: 'KG',
    expected: '550.25 kg',
  },
  {
    name: 'piece allocation',
    plan: { ...allocation, quantityUnit: 'PIECES', totalQuantity: 550 },
    count: 6,
    perLot: 100,
    unit: 'PIECES',
    expected: '550 pieces',
  },
  {
    name: 'legacy plan',
    plan: null,
    count: 5,
    perLot: 12.25,
    unit: 'KG',
    expected: '61.25 kg',
  },
  {
    name: 'no planned lots',
    plan: null,
    count: 0,
    perLot: 100,
    unit: 'KG',
    expected: 'Not provided',
  },
  {
    name: 'missing quantity',
    plan: null,
    count: 5,
    perLot: null,
    unit: 'KG',
    expected: 'Not provided',
  },
  {
    name: 'unrecognised allocation',
    plan: '{invalid',
    count: 0,
    perLot: null,
    unit: 'KG',
    expected: 'Not provided',
  },
])(
  'shows draft planned quantity from $name instead of the actual lot total',
  async ({ plan, count, perLot, unit, expected }) => {
    const original = vi.mocked(apiClient.get).getMockImplementation()!;
    vi.mocked(apiClient.get).mockImplementation((url, config) =>
      url === `styles/${styleResponse.id}`
        ? Promise.resolve({
            status: 200,
            data: {
              ...styleResponse,
              status: 'DRAFT',
              total_quantity: 0,
              lot_allocation: plan,
              lot_count: count,
              lot_quantity: perLot,
              quantity_unit: unit,
            },
          })
        : original(url, config),
    );
    setup();
    const label = await screen.findByText('Planned total quantity');
    expect(label.nextElementSibling?.textContent).toBe(expected);
    expect(screen.queryByText('Total Quantity')).not.toBeInTheDocument();
  },
);

it.each([
  ['RELEASED', 0],
  ['RELEASED', 24],
  ['IN_PRODUCTION', 24],
  ['COMPLETED', 24],
])(
  'displays %s backend total quantity %s in kg instead of the planned quantity',
  async (status, total) => {
    const original = vi.mocked(apiClient.get).getMockImplementation()!;
    vi.mocked(apiClient.get).mockImplementation((url, config) =>
      url === `styles/${styleResponse.id}`
        ? Promise.resolve({
            status: 200,
            data: {
              ...styleResponse,
              status,
              lot_allocation: allocation,
              lot_count: 5,
              lot_quantity: 100,
              quantity_unit: 'KG',
              total_quantity: total,
            },
          })
        : original(url, config),
    );
    setup();
    const label = await screen.findByText('Total Quantity');
    expect(label.nextElementSibling).toHaveTextContent(
      new RegExp(`^${total} kg$`),
    );
    expect(
      screen.queryByText('Garment Quantity per Lot'),
    ).not.toBeInTheDocument();
  },
);

it('shows the saved target separately for repeated process occurrences', async () => {
  vi.mocked(apiClient.get).mockImplementation(async (url) => ({
    status: 200,
    data:
      url === 'ui/lookups'
        ? { processes: apiPage(styleProcessOptions, undefined, 20) }
        : url.endsWith('/derived-route')
          ? [
              {
                ...styleRouteResponse[0],
                processes: [
                  {
                    ...styleRouteResponse[0].processes[0],
                    targetDurationSeconds: 3725,
                  },
                  {
                    ...styleRouteResponse[0].processes[0],
                    sequence: 2,
                    targetDurationSeconds: 2100,
                  },
                ],
              },
            ]
          : url.endsWith('/revisions')
            ? apiPage([], undefined, 10)
            : styleResponse,
  }));
  setup();
  expect(await screen.findByText('1 hr 2 min 5 sec')).toBeVisible();
  expect(screen.getByText('0 hr 35 min 0 sec')).toBeVisible();
});
