import { useEffect, useRef, useState } from 'react';

/**
 * Animated number: eases from the previous value to `value` over
 * `duration` ms using requestAnimationFrame (easeOutExpo).
 * Respects prefers-reduced-motion by jumping straight to the value.
 * Returns the current (float) number — format it at render time.
 */
export default function useCountUp(value, duration = 1100) {
  const target = Number.isFinite(Number(value)) ? Number(value) : 0;
  const [current, setCurrent] = useState(0);
  const fromRef = useRef(0);
  const rafRef = useRef(null);

  useEffect(() => {
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced || duration <= 0) {
      fromRef.current = target;
      setCurrent(target);
      return undefined;
    }

    const from = fromRef.current;
    if (from === target) {
      setCurrent(target);
      return undefined;
    }

    let start = null;
    const tick = (now) => {
      if (start === null) start = now;
      const progress = Math.min((now - start) / duration, 1);
      const eased = progress === 1 ? 1 : 1 - Math.pow(2, -10 * progress);
      const next = from + (target - from) * eased;
      fromRef.current = next;
      setCurrent(next);
      if (progress < 1) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        fromRef.current = target;
      }
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [target, duration]);

  return current;
}
