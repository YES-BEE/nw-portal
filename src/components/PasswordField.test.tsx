import { useState } from 'react';
import { fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it } from 'vitest';
import { renderWithProviders } from '../test/render';
import { PasswordField } from './PasswordField';
import { isValidPin } from './pinValidation';

function Example() {
  const [value, setValue] = useState('');
  return (
    <PasswordField
      label="PIN"
      placeholder="Enter a 4-digit password"
      value={value}
      onChange={setValue}
      autoComplete="new-password"
    />
  );
}
it('supports numeric paste, leading zeros, masking, reveal, and keyboard editing', async () => {
  const user = userEvent.setup();
  renderWithProviders(<Example />);
  const input = screen.getByLabelText(/PIN/, { selector: 'input' });
  expect(input).toHaveAttribute('maxlength', '4');
  expect(input).toHaveAttribute('placeholder', 'Enter a 4-digit password');
  await user.click(input);
  await user.paste('0042');
  expect(input).toHaveValue('0042');
  expect(input).toHaveAttribute('type', 'password');
  await user.click(screen.getByRole('button', { name: 'Show PIN' }));

  expect(input).toHaveAttribute('type', 'text');
  await user.click(input);
  await user.keyboard('{End}{Backspace}7');
  expect(input).toHaveValue('0047');
  await user.clear(input);
  await user.type(input, 'ab-1e.2');
  expect(input).toHaveValue('12');
  fireEvent.change(input, { target: { value: '12345' } });
  expect(input).toHaveValue('12');
});
it.each(['', '1', '123', '12345', '1e03', '12 3', '１２３４'])(
  'rejects an invalid PIN %j',
  (value) => {
    expect(isValidPin(value)).toBe(false);
  },
);
it('accepts exactly four digits including leading zeros', () => {
  expect(isValidPin('0042')).toBe(true);
});
