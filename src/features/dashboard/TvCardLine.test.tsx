import { act, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { TvCardLine } from './TvCardLine';

afterEach(() => vi.unstubAllGlobals());
it('scrolls only overflowing text, preserves the track across refreshes and disconnects on close', () => {
  let measure = () => {};
  const disconnect = vi.fn();
  const observe = vi.fn();
  const create = vi.fn(
    class {
      constructor(callback: () => void) {
        measure = callback;
      }
      observe = observe;
      disconnect = disconnect;
    },
  );
  vi.stubGlobal('ResizeObserver', create);
  const { rerender, unmount } = render(
    <TvCardLine text="Process and machine details" />,
  );
  const track = screen.getByText('Process and machine details');
  const viewport = track.closest('.station-card-line')!;
  Object.defineProperty(viewport, 'clientWidth', {
    configurable: true,
    value: 200,
  });
  Object.defineProperty(track, 'scrollWidth', {
    configurable: true,
    value: 500,
  });
  act(measure);
  expect(viewport).toHaveClass('is-overflowing');
  expect(viewport).toHaveStyle({ '--tv-line-overflow': '-300px' });
  rerender(<TvCardLine text="Updated process and machine details" />);
  expect(screen.getByText('Updated process and machine details')).toBe(track);
  expect(create).toHaveBeenCalledTimes(1);
  Object.defineProperty(viewport, 'clientWidth', {
    configurable: true,
    value: 600,
  });
  act(measure);
  expect(viewport).not.toHaveClass('is-overflowing');
  unmount();
  expect(disconnect).toHaveBeenCalledOnce();
  expect(observe).toHaveBeenCalledTimes(2);
});
