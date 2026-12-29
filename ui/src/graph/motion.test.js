import { afterEach, describe, expect, test, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { usePrefersReducedMotion } from './motion';

function fakeMedia(matches) {
  const listeners = new Set();
  const media = {
    matches,
    addEventListener: vi.fn((type, listener) => listeners.add(listener)),
    removeEventListener: vi.fn((type, listener) => listeners.delete(listener)),
    change(next) {
      media.matches = next;
      listeners.forEach((listener) => listener());
    },
  };
  return media;
}

afterEach(() => {
  delete window.matchMedia;
  vi.restoreAllMocks();
});

describe('usePrefersReducedMotion', () => {
  test('usePrefersReducedMotion_noMatchMedia_isFalse', () => {
    const { result } = renderHook(() => usePrefersReducedMotion());

    expect(result.current).toBe(false);
  });

  test('usePrefersReducedMotion_systemAsksForLess_isTrue', () => {
    const media = fakeMedia(true);
    window.matchMedia = vi.fn(() => media);

    const { result } = renderHook(() => usePrefersReducedMotion());

    expect(result.current).toBe(true);
    expect(window.matchMedia).toHaveBeenCalledWith('(prefers-reduced-motion: reduce)');
  });

  test('usePrefersReducedMotion_settingChanged_followsIt', () => {
    const media = fakeMedia(false);
    window.matchMedia = vi.fn(() => media);
    const { result } = renderHook(() => usePrefersReducedMotion());

    act(() => media.change(true));

    expect(result.current).toBe(true);
    expect(media.addEventListener).toHaveBeenCalledWith('change', expect.any(Function));
  });

  test('usePrefersReducedMotion_unmounted_stopsListening', () => {
    const media = fakeMedia(false);
    window.matchMedia = vi.fn(() => media);
    const { unmount } = renderHook(() => usePrefersReducedMotion());

    unmount();

    expect(media.removeEventListener).toHaveBeenCalledWith('change', media.addEventListener.mock.calls[0][1]);
  });

  test('usePrefersReducedMotion_matchMediaAnswersNull_throws', () => {
    window.matchMedia = vi.fn(() => null);
    vi.spyOn(console, 'error').mockImplementation(() => {});

    expect(() => renderHook(() => usePrefersReducedMotion())).toThrow(TypeError);
  });
});
