/** Compare bounded intent and tool data without accepting class instances or invoking property getters. */
export function equalPlainData(actual: unknown, expected: unknown): boolean {
  if (Object.is(actual, expected)) return true;
  if (!actual || !expected || typeof actual !== 'object' || typeof expected !== 'object') return false;

  const prototype = Object.getPrototypeOf(expected);
  if ((prototype !== Object.prototype && prototype !== Array.prototype) || Object.getPrototypeOf(actual) !== prototype) return false;

  const keys = Reflect.ownKeys(expected);
  return Reflect.ownKeys(actual).length === keys.length && keys.every((key) => {
    const left = Object.getOwnPropertyDescriptor(actual, key);
    const right = Object.getOwnPropertyDescriptor(expected, key);
    return !!left && 'value' in left && !!right && 'value' in right && equalPlainData(left.value, right.value);
  });
}
