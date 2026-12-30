/** The bands of the filters « Prix d’entrée » and « Temps écoulé ». Change them here only. */

export interface Range {
  id: string;
  label: string;
  /** Both included. */
  from: number;
  to: number;
}

export const PRICE_RANGES: readonly Range[] = [
  { id: "0-100", label: "100 ou moins", from: 0, to: 100 },
  { id: "101-1000", label: "101 à 1\u00a0000", from: 101, to: 1_000 },
  { id: "1001-", label: "Plus de 1\u00a0000", from: 1_001, to: Infinity },
];

/** In whole minutes. */
export const TIME_RANGES: readonly Range[] = [
  { id: "0-5", label: "Moins de 5 min", from: 0, to: 4 },
  { id: "5-20", label: "5 à 20 min", from: 5, to: 20 },
  { id: "20-", label: "Plus de 20 min", from: 21, to: Infinity },
];

export const inRange = (value: number, id: string, ranges: readonly Range[]) => {
  const range = ranges.find((one) => one.id === id);
  return !range || (value >= range.from && value <= range.to);
};
