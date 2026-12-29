import { useEffect, useState } from 'react';

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

/** Answers whether the system asks for less motion, and follows the setting while the page is open. */
export function usePrefersReducedMotion() {
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(readPrefersReducedMotion);

  useEffect(() => {
    const media = window.matchMedia?.(REDUCED_MOTION_QUERY);
    if (!media) {
      return undefined;
    }
    const follow = () => setPrefersReducedMotion(media.matches);
    media.addEventListener('change', follow);
    return () => media.removeEventListener('change', follow);
  }, []);

  return prefersReducedMotion;
}

function readPrefersReducedMotion() {
  return window.matchMedia?.(REDUCED_MOTION_QUERY).matches ?? false;
}

// A task under way beats twice and rests, on one clock: its circle beats when nothing leaves it, else its links.
export const BEAT_PERIOD_SECONDS = 2.4;
export const BEAT_DELAYS_SECONDS = [0, 0.22];
export const RIPPLE_GROWTH = 16;
