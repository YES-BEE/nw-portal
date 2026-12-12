import { describe, expect, it, vi } from 'vitest';
import { createUuid } from './createUuid';

describe('createUuid', () => {
  it('uses the native UUID generator when available', () => {
    const native = vi.spyOn(crypto, 'randomUUID');
    const id = createUuid();
    expect(native).toHaveBeenCalledOnce();
    expect(native).toHaveReturnedWith(id);
  });

  it('generates distinct version 4 UUIDs when randomUUID is unavailable', () => {
    vi.spyOn(globalThis, 'crypto', 'get').mockReturnValue({
      getRandomValues: crypto.getRandomValues.bind(crypto),
    } as Crypto);
    const ids = Array.from({ length: 100 }, () => createUuid());
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) {
      expect(id).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
      );
    }
  });
});
