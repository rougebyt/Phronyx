type PageResult<T> = { data: T[] | null; error: { message: string } | null }

/**
 * Fetch every row of a query in pages, working around the PostgREST row cap.
 * The query must have a stable, unique ordering.
 */
export async function fetchAllRows<T>(
  queryFactory: (from: number, to: number) => PromiseLike<PageResult<T>>,
  pageSize = 1000
): Promise<T[]> {
  const rows: T[] = []
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await queryFactory(from, from + pageSize - 1)
    if (error) throw new Error(error.message)
    rows.push(...(data ?? []))
    if (!data || data.length < pageSize) return rows
  }
}

export const ACTIVE_ENROLLMENT_STATUSES = ['enrolled', 'transferred_in'] as const
