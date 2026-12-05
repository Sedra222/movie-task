/** The shape of every paginated list response (PLAN §5). */
export interface Paginated<T> {
  items: T[];
  meta: {
    page: number;
    limit: number;
    total: number;
  };
}

/** Builds a Paginated<T> from one page of rows and the total row count. */
export function paginate<T>(
  items: T[],
  total: number,
  query: { page: number; limit: number },
): Paginated<T> {
  return { items, meta: { page: query.page, limit: query.limit, total } };
}
