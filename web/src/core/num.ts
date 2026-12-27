export const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));

/** Arredonda meio para cima. O round() do Python arredonda para o par, por isso a regra é escrita à mão nos dois lados. */
export function round(value: number, digits = 0): number {
  const scale = 10 ** digits;
  return Math.floor(value * scale + 0.5) / scale;
}

export function sum<T>(items: readonly T[], pick: (item: T) => number): number {
  let total = 0;
  for (const item of items) total += pick(item);
  return total;
}
