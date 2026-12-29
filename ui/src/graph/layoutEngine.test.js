import { describe, expect, test, vi } from 'vitest';

const engine = vi.hoisted(() => ({ loadCount: 0 }));

vi.mock('elkjs/lib/elk.bundled.js', () => {
  engine.loadCount += 1;
  return {
    default: class {
      async layout(graph) {
        return { ...graph, width: 0, height: 0 };
      }
    },
  };
});

describe('layoutPlan', () => {
  test('layoutPlan_noPlanDrawnYet_hasNotFetchedTheLayoutEngine', async () => {
    const { layoutPlan } = await import('./layout');

    expect(engine.loadCount).toBe(0);
    await layoutPlan([]);
    expect(engine.loadCount).toBe(1);
  });
});
