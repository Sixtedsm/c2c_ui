// The passages of the outings on the paths: how many went through each cell of about 10 m of the ground, from their GPS
// tracks. The Outings overlay shows them where it has too many tracks to draw: the paths that people take, darker where
// more of them go, instead of a blur of one point for each outing.

import type { LayerSpecification } from 'maplibre-gl';

import c2c from '@/js/apis/c2c';
import { toLonLat } from '@/js/geo/projection';

/** A cell with passages: its center (EPSG:3857), its side, and how many outings went through it */
export type Passage = { x: number; y: number; size: number; count: number };

// The boxes asked for, on a grid, so that the views share them: their side in meters of EPSG:3857, a multiple of the
// cells the API has for it (15 m up to 10 km, 30 m up to 20 km)
const BOX_SIDES = [9000, 18000];
// the most boxes for a view: a wider one shows the density of the outings
const MAX_BOXES = 12;
// the boxes kept, for a map moved back and forth
const KEPT_BOXES = 40;

/** The boxes that cover an extent, or null if there are too many of them */
export function passageBoxes([xmin, ymin, xmax, ymax]: number[], sides = BOX_SIDES): number[][] | null {
  for (const side of sides) {
    const [left, bottom, right, top] = [
      Math.floor(xmin / side),
      Math.floor(ymin / side),
      Math.ceil(xmax / side),
      Math.ceil(ymax / side),
    ];
    if (!((right - left) * (top - bottom) <= MAX_BOXES)) continue;
    const boxes: number[][] = [];
    for (let i = left; i < right; i++) {
      for (let j = bottom; j < top; j++) boxes.push([i * side, j * side, (i + 1) * side, (j + 1) * side]);
    }
    return boxes;
  }
  return null;
}

async function fetchBox(params: Record<string, unknown>): Promise<Passage[]> {
  const { size, cells } = (await c2c.getOutingsPassages(params)).data;
  return cells.map(([i, j, count]) => ({ x: (i + 0.5) * size, y: (j + 0.5) * size, size, count }));
}

const kept = new Map<string, Promise<Passage[]>>();

/** The passages of the boxes, with the filters of the outings. Not aborted: a box asked for is kept for the next view */
export async function fetchPassages(boxes: number[][], filters: Record<string, unknown> = {}): Promise<Passage[]> {
  const answers = await Promise.all(
    boxes.map((box) => {
      const params = { ...filters, bbox: box.join(',') };
      const key = JSON.stringify(params);
      const known = kept.get(key);
      if (known) {
        // the last one used is the last one dropped
        kept.delete(key);
        kept.set(key, known);
        return known;
      }
      const asked = fetchBox(params);
      kept.set(key, asked);
      // asked again next time
      asked.catch(() => kept.delete(key));
      if (kept.size > KEPT_BOXES) kept.delete(kept.keys().next().value!);
      return asked;
    })
  );
  return answers.flat();
}

// The weight of a cell, which is also its opacity: a path that few people take must be seen, and the busiest one of a
// view must not make the others disappear. A logarithm, from one outing to this many
const [MIN_WEIGHT, FULL_COUNT] = [0.12, 40];

/** The features of the passages, for the source of their layer */
export function passageFeatures(passages: Passage[]) {
  const max = Math.min(FULL_COUNT, Math.max(2, ...new Set(passages.map(({ count }) => count))));
  return passages.map(({ x, y, count }) => ({
    type: 'Feature' as const,
    geometry: { type: 'Point' as const, coordinates: toLonLat([x, y]) },
    properties: { weight: Math.min(1, MIN_WEIGHT + ((1 - MIN_WEIGHT) * Math.log(count)) / Math.log(max)) },
  }));
}

/** The layer of the passages, hidden at first (source: passages). Its colors are those of the density of the outings */
export const passagesLayer = (): LayerSpecification => ({
  id: 'passages',
  type: 'heatmap',
  source: 'passages',
  layout: { visibility: 'none' },
  paint: {
    'heatmap-weight': ['get', 'weight'],
    // the cells are a size on the ground: they touch each other at each zoom, for the paths to be lines
    'heatmap-radius': ['interpolate', ['exponential', 2], ['zoom'], 10, 2.5, 11, 3, 13, 5, 15, 14, 18, 112],
    'heatmap-intensity': ['interpolate', ['linear'], ['zoom'], 11, 0.35, 13, 0.8, 15, 0.9],
    'heatmap-opacity': 0.95,
    'heatmap-color': [
      'interpolate',
      ['linear'],
      ['heatmap-density'],
      0,
      'rgba(255, 171, 77, 0)',
      0.08,
      'rgba(255, 171, 77, 0.55)',
      0.3,
      '#ff8a1f',
      0.6,
      '#d9540a',
      1,
      '#6b2400',
    ],
  },
});
