import { describe, expect, it } from 'vitest';
import {
  boxesOverlap,
  layoutTradeoffScatter,
  scatterLabelBoxes,
  scatterMarkerBoxes,
} from '../scatterLayout';

describe('trade-off scatter layout', () => {
  it('keeps labels and markers inside the plot and avoids collisions for Internal cost 3', () => {
    const layout = layoutTradeoffScatter([
      { policy: 'eig_cost', cost: 2.202, accuracy: 0.9996 },
      { policy: 'eig', cost: 3.4236, accuracy: 0.9944 },
      { policy: 'fixed', cost: 2.3392, accuracy: 0.9624 },
      { policy: 'random', cost: 3.4544, accuracy: 0.9084 },
    ]);

    expect(layout.yMax).toBe(1);
    const labels = scatterLabelBoxes(layout);
    const markers = scatterMarkerBoxes(layout);
    for (const label of labels) {
      expect(label.x).toBeGreaterThanOrEqual(layout.plot.x - 1);
      expect(label.y).toBeGreaterThanOrEqual(layout.plot.y - 1);
      expect(label.x + label.width).toBeLessThanOrEqual(layout.plot.x + layout.plot.width + 1);
      expect(label.y + label.height).toBeLessThanOrEqual(layout.plot.y + layout.plot.height + 1);
    }
    for (let i = 0; i < labels.length; i += 1) {
      for (let j = i + 1; j < labels.length; j += 1) {
        expect(boxesOverlap(labels[i], labels[j], 0)).toBe(false);
      }
      for (const marker of markers) {
        expect(boxesOverlap(labels[i], marker, 0)).toBe(false);
      }
    }
  });

  it('uses one composite marker when EIG and EIG/Cost share aggregate metrics', () => {
    const layout = layoutTradeoffScatter([
      { policy: 'eig_cost', cost: 1.4236, accuracy: 0.9948 },
      { policy: 'eig', cost: 1.4236, accuracy: 0.9948 },
      { policy: 'fixed', cost: 1.4504, accuracy: 0.9624 },
      { policy: 'random', cost: 1.8108, accuracy: 0.9904 },
    ]);

    const composite = layout.markers.find((marker) => marker.composite);
    expect(composite).toBeDefined();
    expect(composite?.policies).toEqual(['eig_cost', 'eig']);
    expect(composite?.cost).toBe(1.4236);
    expect(composite?.accuracy).toBe(0.9948);
    expect(layout.markers).toHaveLength(3);
  });
});
