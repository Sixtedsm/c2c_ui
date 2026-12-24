import { afterEach, describe, expect, it, vi } from 'vitest';

import { fetchPassages, passageBoxes, passageFeatures } from './passages';

import c2c from '@/js/apis/c2c';
import { toLonLat } from '@/js/geo/projection';

afterEach(() => vi.restoreAllMocks());

const answer = (cells: number[][], size = 15) => ({ data: { size, cells, truncated: false } }) as never;

describe('passageBoxes', () => {
  it('covers a view with boxes on a grid, which the views share', () => {
    expect(passageBoxes([1000, -500, 10000, 8000])).toEqual([
      [0, -9000, 9000, 0],
      [0, 0, 9000, 9000],
      [9000, -9000, 18000, 0],
      [9000, 0, 18000, 9000],
    ]);
  });

  it('takes bigger boxes for a wide view', () => {
    const boxes = passageBoxes([0, 0, 50000, 30000])!;

    expect(boxes).toHaveLength(6);
    expect(boxes[0]).toEqual([0, 0, 18000, 18000]);
  });

  it('has no boxes for a view that is too wide, or without an extent', () => {
    expect(passageBoxes([0, 0, 200000, 100000])).toBeNull();
    expect(passageBoxes([NaN, NaN, NaN, NaN])).toBeNull();
  });
});

describe('fetchPassages', () => {
  it('gathers the cells of the boxes, with the filters of the outings', async () => {
    const get = vi
      .spyOn(c2c, 'getOutingsPassages')
      .mockResolvedValueOnce(answer([[0, 1, 4]]))
      .mockResolvedValueOnce(answer([[600, 1, 2]]));

    const passages = await fetchPassages(
      [
        [0, 0, 9000, 9000],
        [9000, 0, 18000, 9000],
      ],
      { act: 'hiking' }
    );

    expect(get.mock.calls).toEqual([
      [{ act: 'hiking', bbox: '0,0,9000,9000' }],
      [{ act: 'hiking', bbox: '9000,0,18000,9000' }],
    ]);
    expect(passages).toEqual([
      { x: 7.5, y: 22.5, size: 15, count: 4 },
      { x: 9007.5, y: 22.5, size: 15, count: 2 },
    ]);
  });

  it('asks once for a box, but again after a failure', async () => {
    const box = [[18000, 0, 27000, 9000]];
    const get = vi
      .spyOn(c2c, 'getOutingsPassages')
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValue(answer([]));

    await expect(fetchPassages(box)).rejects.toThrow('offline');
    await fetchPassages(box);
    await fetchPassages(box);

    expect(get).toHaveBeenCalledTimes(2);
  });
});

describe('passageFeatures', () => {
  const weights = (...counts: number[]) =>
    passageFeatures(counts.map((count) => ({ x: 0, y: 0, size: 15, count }))).map(
      ({ properties }) => properties.weight
    );

  it('puts a point at the center of the cells', () => {
    const [feature] = passageFeatures([{ x: 750000, y: 5760000, size: 15, count: 1 }]);

    expect(feature.geometry.coordinates).toEqual(toLonLat([750000, 5760000]));
  });

  it('shows a path that one outing took, and the busiest ones the most', () => {
    const [once, some, most, more] = weights(1, 6, 40, 300);

    expect(once).toBeGreaterThan(0);
    expect(some).toBeGreaterThan(once);
    expect(most).toBe(1);
    expect(more).toBe(1);
  });
});
