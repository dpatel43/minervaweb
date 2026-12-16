export class CacheResult<T> {
  id: T;
  displayValue = '';
  /** A short tag shown after the name in the list, e.g. "Blend" */
  tag?: string | null;
}
