import { describe, expect, it } from 'vitest';
import {
  boxesOverlap,
  boxInside,
  layoutTradeoffScatter,
  scatterAnnotationBoxes,
  scatterLabelBoxes,
  scatterMarkerBoxes,
} from '../scatterLayout';

const COST3 = [
  { policy: 'eig_cost' as const, cost: 2.202, accuracy: 0.9996 },
  { policy: 'eig' as const, cost: 3.4236, accuracy: 0.9944 },
  { policy: 'fixed' as const, cost: 2.3392, accuracy: 0.9624 },
  { policy: 'random' as const, cost: 3.4544, accuracy: 0.9084 },
];

const EQUAL = [
  { policy: 'eig_cost' as const, cost: 1.4236, accuracy: 0.9948 },
  { policy: 'eig' as const, cost: 1.4236, accuracy: 0.9948 },
  { policy: 'fixed' as const, cost: 1.4504, accuracy: 0.9624 },
  { policy: 'random' as const, cost: 1.8108, accuracy: 0.9904 },
];

function assertNoCollisions(layout: ReturnType<typeof layoutTradeoffScatter>) {
  const labels = scatterLabelBoxes(layout);
  const markers = scatterMarkerBoxes(layout);
  const annotations = scatterAnnotationBoxes(layout);
  const svg: { x: number; y: number; width: number; height: number } = {
    x: 0,
    y: 0,
    width: layout.width,
    height: layout.height,
  };

  expect(layout.yTitle.text).toBe('Accuracy (%)');
  expect(boxesOverlap(layout.yTitleBox, layout.yTickBoxes[0] ?? layout.yTitleBox, 2)).toBe(
    layout.yTickBoxes.length === 0,
  );
  for (const tick of layout.yTickBoxes) {
    expect(boxesOverlap(layout.yTitleBox, tick, 3)).toBe(false);
    expect(boxInside(tick, svg, 0)).toBe(true);
  }
  expect(boxInside(layout.yTitleBox, svg, 0)).toBe(true);
  expect(boxInside(layout.xTitleBox, svg, 0)).toBe(true);

  for (const label of labels) {
    expect(boxInside(label, svg, 0)).toBe(true);
    for (const annotation of annotations) {
      expect(boxesOverlap(label, annotation, 1)).toBe(false);
    }
  }
  for (let i = 0; i < labels.length; i += 1) {
    for (let j = i + 1; j < labels.length; j += 1) {
      expect(boxesOverlap(labels[i], labels[j], 0)).toBe(false);
    }
    for (const marker of markers) {
      expect(boxesOverlap(labels[i], marker, 0)).toBe(false);
    }
  }
}

describe('trade-off scatter layout', () => {
  it('keeps the horizontal Accuracy title clear of Y-axis ticks and strategy labels', () => {
    const layout = layoutTradeoffScatter(COST3, { width: 560 });
    expect(layout.yMax).toBe(1);
    expect(layout.yTickLabels.every((label) => !label.includes('.00'))).toBe(true);
    assertNoCollisions(layout);
  });

  it('uses one composite marker when EIG and EIG/Cost share aggregate metrics', () => {
    const layout = layoutTradeoffScatter(EQUAL, { width: 560 });
    const composite = layout.markers.find((marker) => marker.composite);
    expect(composite).toBeDefined();
    expect(composite?.policies).toEqual(['eig_cost', 'eig']);
    expect(composite?.cost).toBe(1.4236);
    expect(composite?.accuracy).toBe(0.9948);
    expect(layout.markers).toHaveLength(3);
    assertNoCollisions(layout);
  });

  it('keeps mobile scatter annotations separated at a 360 px chart width', () => {
    const layout = layoutTradeoffScatter(COST3, { width: 332, mobile: true });
    expect(layout.mobile).toBe(true);
    expect(layout.height).toBeGreaterThanOrEqual(360);
    assertNoCollisions(layout);
  });
});
