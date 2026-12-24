// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { forgetUser } from './favourites-cache';
import { keepPreparation, readPreparation } from './preparations-cache';

import type { OutingPreparation } from '@/js/apis/c2c/schemas';

const stored = vi.hoisted(() => new Map<string, unknown>());
vi.mock('idb-keyval', () => ({
  get: (key: string) => Promise.resolve(stored.get(key)),
  set: (key: string, value: unknown) => Promise.resolve(stored.set(key, value)),
  del: (key: string) => Promise.resolve(stored.delete(key)),
  delMany: (keys: string[]) => Promise.resolve(keys.forEach((key) => stored.delete(key))),
  keys: () => Promise.resolve([...stored.keys()]),
}));

const preparation = { token: 'abc', version: 2 } as OutingPreparation;

describe('the preparations kept on the device', () => {
  beforeEach(() => stored.clear());

  it('are read again by the same user only', async () => {
    await keepPreparation(7, preparation);
    expect(await readPreparation(7, 'abc')).toEqual(preparation);
    expect(await readPreparation(70, 'abc')).toBeUndefined();
  });

  it('go when their user signs out, not those of the others', async () => {
    await keepPreparation(7, preparation);
    await keepPreparation(70, preparation);
    await forgetUser(7);
    expect(await readPreparation(7, 'abc')).toBeUndefined();
    expect(await readPreparation(70, 'abc')).toEqual(preparation);
  });
});
