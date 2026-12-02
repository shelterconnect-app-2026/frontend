export interface CursorPage<T> {
  data: T[];
  nextCursor: string | null;
}

/** Publish only complete snapshots: a failed later page is not an authoritative deletion. */
export async function collectPages<T extends { id: string }>(
  fetchPage: (cursor?: string) => Promise<CursorPage<T>>, signal: AbortSignal,
): Promise<T[]> {
  const items = new Map<string, T>();
  const cursors = new Set<string>();
  let cursor: string | undefined;
  do {
    if (signal.aborted) throw new Error('조회가 취소됐어요.');
    const page = await fetchPage(cursor);
    if (signal.aborted) throw new Error('조회가 취소됐어요.');
    for (const item of page.data) items.set(item.id, item);
    cursor = page.nextCursor ?? undefined;
    if (cursor && cursors.has(cursor)) throw new Error('목록의 다음 페이지를 확인하지 못했어요.');
    if (cursor) cursors.add(cursor);
  } while (cursor);
  return [...items.values()];
}

/** Bound per-dog enrichment instead of starting hundreds of HTTP requests at once. */
export async function mapConcurrent<T, R>(items: T[], map: (item: T) => Promise<R>, signal: AbortSignal): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let index = 0;
  await Promise.all(Array.from({ length: Math.min(4, items.length) }, async () => {
    while (!signal.aborted) {
      const current = index++;
      if (current >= items.length) return;
      results[current] = await map(items[current]);
    }
  }));
  if (signal.aborted) throw new Error('조회가 취소됐어요.');
  return results;
}
