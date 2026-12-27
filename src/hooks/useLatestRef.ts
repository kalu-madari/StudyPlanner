import { useRef, type MutableRefObject } from 'react';

/**
 * Returns a mutable ref whose `.current` always holds the latest render value.
 * Lets view-level event listeners register once with zero stale closures and
 * zero listener churn.
 */
export function useLatestRef<T>(value: T): MutableRefObject<T> {
  const ref = useRef(value);
  ref.current = value;
  return ref;
}
