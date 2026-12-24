import { useState } from 'react';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { renderWithProviders } from '../../test/render';
import { lotStyleOption } from '../../test/lots';
import { LotForm } from './LotForm';
import { LotAllocationCalculator } from './LotAllocationCalculator';
import { emptyAllocation, savedAllocation } from './lotAllocation';

function newLotForm() {
  return (
    <LotForm
      styles={[lotStyleOption]}
      initialStyleId={lotStyleOption.id}
      onClose={vi.fn()}
      onCreated={vi.fn()}
      onReload={vi.fn()}
    />
  );
}
function Calculator() {
  const [value, setValue] = useState(() => emptyAllocation('KG'));
  return (
    <LotAllocationCalculator
      value={value}
      onChange={setValue}
      optional
      lockedUnit
    />
  );
}
it('starts fresh allocation sessions with blank targets instead of restoring previous input', async () => {
  const user = userEvent.setup();
  const first = renderWithProviders(newLotForm());
  expect(
    screen.getByRole('spinbutton', { name: 'Target lot size' }),
  ).toHaveValue(null);
  await user.type(
    screen.getByRole('spinbutton', { name: 'Target lot size' }),
    '137',
  );
  await user.type(
    screen.getByRole('spinbutton', { name: 'Total incoming quantity' }),
    '550',
  );
  first.unmount();
  renderWithProviders(newLotForm());
  expect(
    screen.getByRole('spinbutton', { name: 'Target lot size' }),
  ).toHaveValue(null);
  expect(
    screen.getByRole('spinbutton', { name: 'Total incoming quantity' }),
  ).toHaveValue(null);
});
it('clears the target, incoming total and manual rows while retaining the style unit', async () => {
  const user = userEvent.setup();
  renderWithProviders(<Calculator />);
  await user.type(
    screen.getByRole('spinbutton', { name: 'Total incoming quantity' }),
    '550',
  );
  await user.type(
    screen.getByRole('spinbutton', { name: 'Target lot size' }),
    '100',
  );
  await user.click(screen.getByRole('combobox', { name: 'Allocation mode' }));
  await user.click(screen.getByRole('option', { name: 'Manual edit' }));
  expect(
    screen.getByRole('spinbutton', { name: 'Lot 1 quantity' }),
  ).toHaveValue(100);
  await user.click(
    screen.getByRole('button', { name: 'Clear lot allocation' }),
  );
  expect(
    screen.getByRole('spinbutton', { name: 'Target lot size' }),
  ).toHaveValue(null);
  expect(
    screen.getByRole('spinbutton', { name: 'Total incoming quantity' }),
  ).toHaveValue(null);
  expect(
    screen.queryByRole('spinbutton', { name: 'Lot 1 quantity' }),
  ).not.toBeInTheDocument();
  expect(
    screen.getByRole('combobox', { name: 'Allocation mode' }),
  ).toHaveTextContent('Full lots + remainder');
  expect(
    screen.getByRole('combobox', { name: 'Quantity unit' }),
  ).toHaveTextContent('kg');
});
it('resets allocation inputs when another style is selected', async () => {
  const user = userEvent.setup();
  renderWithProviders(
    <LotForm
      styles={[
        lotStyleOption,
        {
          ...lotStyleOption,
          id: 'another',
          style_number: 'STYLE-OTHER',
          quantity_unit: 'PIECES',
        },
      ]}
      initialStyleId={lotStyleOption.id}
      onClose={vi.fn()}
      onCreated={vi.fn()}
      onReload={vi.fn()}
    />,
  );
  await user.type(
    screen.getByRole('spinbutton', { name: 'Target lot size' }),
    '137',
  );
  await user.type(
    screen.getByRole('spinbutton', { name: 'Total incoming quantity' }),
    '550',
  );
  await user.click(screen.getByRole('combobox', { name: /^Style/ }));
  await user.click(screen.getByRole('option', { name: 'STYLE-OTHER' }));
  expect(
    screen.getByRole('spinbutton', { name: 'Target lot size' }),
  ).toHaveValue(null);
  expect(
    screen.getByRole('spinbutton', { name: 'Total incoming quantity' }),
  ).toHaveValue(null);
  expect(
    screen.getByRole('combobox', { name: 'Quantity unit' }),
  ).toHaveTextContent('Pieces');
});
it('keeps an explicitly saved target when editing an existing allocation', () => {
  const value = savedAllocation({
    quantityUnit: 'KG',
    totalQuantity: 600,
    targetLotSize: 120,
    mode: 'FULL_REMAINDER',
  });
  renderWithProviders(
    <LotAllocationCalculator
      value={value}
      onChange={vi.fn()}
      optional
      lockedUnit
    />,
  );
  expect(
    screen.getByRole('spinbutton', { name: 'Target lot size' }),
  ).toHaveValue(120);
  expect(
    screen.getByRole('spinbutton', { name: 'Total incoming quantity' }),
  ).toHaveValue(600);
});
