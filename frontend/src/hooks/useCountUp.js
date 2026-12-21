/**
 * Static number hook (kept for API compatibility with existing callers).
 * Count-up animation was removed: it caused overlapping/ghosted digits
 * while values changed. Returns the final value immediately, which also
 * fully respects prefers-reduced-motion.
 */
export default function useCountUp(value) {
  return Number.isFinite(Number(value)) ? Number(value) : 0;
}
