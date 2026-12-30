/**
 * Shared searchParams helpers for admin list pages: every page reads and
 * writes its own address the same way.
 */

export type RawParams = Promise<Record<string, string | string[] | undefined>>;

/** The text of each parameter, "" when it is absent or given twice. */
export async function readParams(raw: RawParams) {
  const params = await raw;
  const text = (name: string) => {
    const value = params[name];
    return typeof value === "string" ? value.trim().slice(0, 120) : "";
  };
  return {
    text,
    page: parsePositiveInt(text("page"), 1),
    /** The value when it is one of these, else undefined. */
    oneOf: <T extends string>(name: string, values: readonly T[]) =>
      values.find((value) => value === text(name)),
  };
}

/** Positive int from a query param, falling back when absent/invalid. */
export function parsePositiveInt(value: string | undefined, fallback: number): number {
  const parsed = Number.parseInt(value ?? "", 10);
  return Number.isSafeInteger(parsed) && parsed > 0 ? Math.min(parsed, 1_000_000) : fallback;
}

/** An address with only the parameters which say something. */
export function hrefWith(path: string, params: Record<string, string | number | undefined>): string {
  const query = new URLSearchParams();
  for (const [name, value] of Object.entries(params)) {
    if (value !== undefined && value !== "" && !(name === "page" && value === 1)) {
      query.set(name, String(value));
    }
  }
  return query.size ? `${path}?${query}` : path;
}

/** 0, which is refused, for anything but a whole number: « 12.5 » is not 125. */
export function parseInteger(value: string): number {
  const digits = value.replace(/\s/g, "");
  return /^\d+$/.test(digits) ? Number(digits) : 0;
}
