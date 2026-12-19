import { useEffect, useState } from 'react';

/**
 * Returns a debounced copy of `value` that updates after `delayMs` of inactivity.
 * Immediately resets when `value` becomes empty so clearing a search feels instant.
 */
export function useDebouncedValue<T>(value: T, delayMs = 250): T {
  const [debounced, setDebounced] = useState<T>(value);

  useEffect(() => {
    if (value === '' || value === null || value === undefined) {
      setDebounced(value);
      return;
    }
    const timer = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);

  return debounced;
}
