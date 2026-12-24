import { Profiler, useState } from 'react';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { renderWithProviders } from '../../test/render';
import { LotAllocationCalculator } from './LotAllocationCalculator';
import {
  allocationPreview,
  emptyAllocation,
  type AllocationDraft,
} from './lotAllocation';

function Controlled({
  initial,
  onChange = () => {},
}: {
  initial: AllocationDraft;
  onChange?: (value: AllocationDraft) => void;
}) {
  const [value, setValue] = useState(initial);
  return (
    <LotAllocationCalculator
      value={value}
      onChange={(next) => {
        setValue(next);
        onChange(next);
      }}
      optional
      lockedUnit
    />
  );
}
function fullDraft(total = '10000', target = '10'): AllocationDraft {
  return { ...emptyAllocation('KG'), total, target };
}
function manualDraft(count = 100): AllocationDraft {
  return {
    ...fullDraft(String(count * 10)),
    mode: 'MANUAL',
    quantities: Array(count).fill('10'),
  };
}
async function selectMode(
  user: ReturnType<typeof userEvent.setup>,
  name: string,
) {
  await user.click(screen.getByRole('combobox', { name: 'Allocation mode' }));
  await user.click(screen.getByRole('option', { name }));
}
const quantityInputs = () =>
  screen.getAllByRole('spinbutton', { name: /^Lot \d+ quantity$/ });

it('commits a loading indicator before opening manual edit and limits rendered inputs for 1000 lots', async () => {
  const user = userEvent.setup(),
    onChange = vi.fn();
  let showedProgress = false;
  renderWithProviders(
    <Profiler
      id="calculator"
      onRender={() => {
        if (document.querySelector('[aria-label="Preparing lot entries"]'))
          showedProgress = true;
      }}
    >
      <Controlled initial={fullDraft()} onChange={onChange} />
    </Profiler>,
  );
  await selectMode(user, 'Manual edit');
  expect(showedProgress).toBe(true);
  expect(
    screen.queryByRole('progressbar', { name: 'Preparing lot entries' }),
  ).not.toBeInTheDocument();
  expect(quantityInputs()).toHaveLength(25);
  expect(
    screen.getByRole('spinbutton', { name: 'Lot 25 quantity' }),
  ).toHaveValue(10);
  expect(
    screen.queryByRole('spinbutton', { name: 'Lot 26 quantity' }),
  ).not.toBeInTheDocument();
  expect(onChange.mock.lastCall![0].quantities).toHaveLength(1000);
});
it('preserves edits and validates the full allocation across pages', async () => {
  const user = userEvent.setup(),
    onChange = vi.fn();
  renderWithProviders(
    <Controlled initial={manualDraft(1000)} onChange={onChange} />,
  );
  await user.click(screen.getByRole('button', { name: 'Go to next page' }));
  const next = screen.getByRole('spinbutton', { name: 'Lot 26 quantity' });
  await user.clear(next);
  await user.type(next, '8');
  await user.click(screen.getByRole('button', { name: 'Go to previous page' }));
  const first = screen.getByRole('spinbutton', { name: 'Lot 1 quantity' });
  await user.clear(first);
  await user.type(first, '12');
  await user.click(screen.getByRole('button', { name: 'Go to next page' }));
  expect(
    screen.getByRole('spinbutton', { name: 'Lot 26 quantity' }),
  ).toHaveValue(8);
  const value = onChange.mock.lastCall![0] as AllocationDraft;
  expect(value.quantities).toHaveLength(1000);
  expect(value.quantities[0]).toBe('12');
  expect(value.quantities[999]).toBe('10');
  expect(allocationPreview(value).valid).toBe(true);
});
it('opens a newly added row on the last page and recovers when that last row is removed', async () => {
  const user = userEvent.setup(),
    onChange = vi.fn();
  renderWithProviders(
    <Controlled initial={manualDraft()} onChange={onChange} />,
  );
  await user.click(screen.getByRole('button', { name: 'Add lot row' }));
  expect(
    screen.getByRole('spinbutton', { name: 'Lot 101 quantity' }),
  ).toHaveValue(null);
  expect(screen.getByText(/Lots: 101/)).toBeVisible();
  await user.click(screen.getByRole('button', { name: 'Remove lot 101' }));
  expect(
    screen.getByRole('spinbutton', { name: 'Lot 100 quantity' }),
  ).toHaveValue(10);
  expect(quantityInputs()).toHaveLength(25);
  expect(onChange.mock.lastCall![0].quantities).toHaveLength(100);
});
it('supports larger pages and resets to the first page after changing allocation mode', async () => {
  const user = userEvent.setup();
  renderWithProviders(<Controlled initial={manualDraft(1000)} />);
  await user.click(screen.getByRole('combobox', { name: 'Rows per page:' }));
  await user.click(screen.getByRole('option', { name: '50' }));
  expect(quantityInputs()).toHaveLength(50);
  await user.click(screen.getByRole('button', { name: 'Go to next page' }));
  expect(
    screen.getByRole('spinbutton', { name: 'Lot 51 quantity' }),
  ).toBeVisible();
  await selectMode(user, 'Equal distribution');
  await selectMode(user, 'Manual edit');
  expect(
    screen.getByRole('spinbutton', { name: 'Lot 1 quantity' }),
  ).toBeVisible();
  expect(quantityInputs()).toHaveLength(50);
});
