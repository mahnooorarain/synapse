import { useEffect, useRef } from 'react';

/**
 * Reveal hook (kept for API compatibility). Entrance/reveal animation was
 * removed: staggered translate/opacity on cards caused ghosted, duplicated
 * text. Content is visible immediately; `is-visible` is added for any
 * legacy CSS that still keys off it.
 */
export default function useReveal() {
  const ref = useRef(null);
  useEffect(() => { ref.current?.classList.add('is-visible'); }, []);
  return ref;
}
