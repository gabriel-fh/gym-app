/** What one page of a Supabase read answers. */
type Page<T> = PromiseLike<{ data: T[] | null; error: { message: string } | null }>;

/** The most rows the API returns in one answer (`max_rows` in supabase/config.toml). */
export const PAGE_SIZE = 1000;

/**
 * Every row of a read, page after page, so a long phase is not cut at the first
 * thousand. The read must be ordered by a unique column, or a row can fall between two
 * pages. A failed page fails the whole read: part of the rows passed off as all of
 * them is the error this exists to prevent.
 */
export async function readAll<T>(page: (from: number, to: number) => Page<T>): Promise<T[]> {
  const rows: T[] = [];

  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await page(from, from + PAGE_SIZE - 1);

    if (error) {
      throw new Error(error.message);
    }

    rows.push(...(data ?? []));

    if (!data || data.length < PAGE_SIZE) {
      return rows;
    }
  }
}

/** A long list of ids split so each request stays well under the URL limit. */
export function chunks<T>(items: readonly T[], size = 100): T[][] {
  const out: T[][] = [];

  for (let index = 0; index < items.length; index += size) {
    out.push(items.slice(index, index + size));
  }

  return out;
}
