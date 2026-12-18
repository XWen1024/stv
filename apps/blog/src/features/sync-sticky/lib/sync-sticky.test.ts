import { describe, expect, it } from 'vitest';
import { resolveActiveStepIndex, resolveTriggerY } from './sync-sticky';

describe('resolveActiveStepIndex', () => {
  it('picks the last step whose top crossed the anchor line', () => {
    const tops = [-320, -40, 260, 580, 900];
    expect(resolveActiveStepIndex(tops, 320)).toBe(2);
    expect(resolveActiveStepIndex(tops, -20)).toBe(1);
    expect(resolveActiveStepIndex(tops, -500)).toBe(0);
    expect(resolveActiveStepIndex(tops, 1200)).toBe(4);
  });

  it('defaults to step 0 for empty input', () => {
    expect(resolveActiveStepIndex([], 320)).toBe(0);
  });
});

describe('resolveTriggerY', () => {
  it('uses trigger fraction directly for side-by-side layout', () => {
    expect(resolveTriggerY(848, { width: 480, bottom: 520 }, 900, 0.42)).toBeCloseTo(378);
  });

  it('shifts trigger below the stage when stacked on narrow viewports', () => {
    expect(resolveTriggerY(360, { width: 360, bottom: 340 }, 800, 0.42)).toBeCloseTo(388);
  });
});
