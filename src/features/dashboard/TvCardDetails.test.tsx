import { act, render, screen, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { TvCardDetails } from './TvCardDetails';
afterEach(() => vi.unstubAllGlobals());

it('exposes each label/value once to accessibility and preserves the looping track on refresh', () => {
  const fields = [
    { label: 'Process', value: 'Washing' },
    { label: 'Delay', value: '+25s', alert: true },
  ];
  const { rerender } = render(<TvCardDetails fields={fields} />);
  const groups = screen.getAllByRole('group', { name: 'Lot details' });
  expect(groups).toHaveLength(1);
  const details = within(groups[0]);
  expect(details.getByText('Process:').parentElement).toContainElement(
    details.getByText('Washing'),
  );
  expect(details.getByText('+25s').parentElement).toHaveClass('is-alert');
  const track = groups[0].parentElement!;
  const copy = track.querySelector('[aria-hidden="true"]')!;
  expect(copy).toHaveTextContent('Washing');
  expect(copy).toHaveTextContent('+25s');
  rerender(
    <TvCardDetails fields={[fields[0], { ...fields[1], value: '+30s' }]} />,
  );
  expect(screen.getByRole('group', { name: 'Lot details' }).parentElement).toBe(
    track,
  );
  expect(within(groups[0]).getByText('+30s')).toBeVisible();
  expect(copy).toHaveTextContent('+30s');
});

it('starts scrolling only when fields overflow and stops when the card gets wider', () => {
  let measure = () => {};
  const disconnect = vi.fn();
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(callback: () => void) {
        measure = callback;
      }
      observe = vi.fn();
      disconnect = disconnect;
    },
  );
  const { rerender, unmount } = render(
    <TvCardDetails fields={[{ label: 'Process', value: 'Washing' }]} />,
  );
  const group = screen.getByRole('group', { name: 'Lot details' });
  const viewport = group.closest('.station-details-ticker')!;
  Object.defineProperty(viewport, 'clientWidth', {
    configurable: true,
    value: 500,
  });
  Object.defineProperty(group, 'scrollWidth', {
    configurable: true,
    value: 300,
  });
  act(measure);
  expect(viewport).not.toHaveClass('is-overflowing');
  rerender(
    <TvCardDetails
      fields={[
        { label: 'Process', value: 'Washing' },
        { label: 'Machines', value: 'Machine one, machine two, machine three' },
      ]}
    />,
  );
  Object.defineProperty(group, 'scrollWidth', {
    configurable: true,
    value: 750,
  });
  act(measure);
  expect(viewport).toHaveClass('is-overflowing');
  Object.defineProperty(viewport, 'clientWidth', {
    configurable: true,
    value: 900,
  });
  act(measure);
  expect(viewport).not.toHaveClass('is-overflowing');
  unmount();
  expect(disconnect).toHaveBeenCalledOnce();
});
