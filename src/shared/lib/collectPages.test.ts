import { collectPages, mapConcurrent } from './collectPages';

test('reads beyond the first 50 records and deduplicates records shifted between pages', async () => {
  const first = Array.from({ length: 50 }, (_, id) => ({ id: String(id) }));
  const page = jest.fn().mockResolvedValueOnce({ data: first, nextCursor: 'page2' })
    .mockResolvedValueOnce({ data: [{ id: '49' }, { id: '50' }], nextCursor: null });
  const result = await collectPages(page, new AbortController().signal);
  expect(result).toHaveLength(51);
  expect(page.mock.calls.map(call => call[0])).toEqual([undefined, 'page2']);
  expect(result.at(-1)).toEqual({ id: '50' });
});

test('a later-page failure rejects the snapshot instead of publishing a partial deletion', async () => {
  const page = jest.fn().mockResolvedValueOnce({ data: [{ id: 'a' }], nextCursor: 'more' })
    .mockRejectedValueOnce(new Error('offline'));
  await expect(collectPages(page, new AbortController().signal)).rejects.toThrow('offline');
});

test('repeated server cursors stop rather than causing an unbounded request loop', async () => {
  const page = jest.fn().mockResolvedValue({ data: [], nextCursor: 'same' });
  await expect(collectPages(page, new AbortController().signal)).rejects.toThrow('다음 페이지');
  expect(page).toHaveBeenCalledTimes(2);
});

test('aborting a page prevents the next page request', async () => {
  const controller = new AbortController();
  const page = jest.fn(async () => { controller.abort(); return { data: [{ id: 'a' }], nextCursor: 'more' }; });
  await expect(collectPages(page, controller.signal)).rejects.toThrow('취소');
  expect(page).toHaveBeenCalledTimes(1);
});

test('enrichment preserves order and limits concurrency to four dogs', async () => {
  let active = 0; let peak = 0;
  const releases: (() => void)[] = [];
  const work = mapConcurrent([0, 1, 2, 3, 4, 5], async value => {
    active++; peak = Math.max(peak, active);
    await new Promise<void>(resolve => releases.push(resolve));
    active--; return value * 2;
  }, new AbortController().signal);
  expect(releases).toHaveLength(4);
  releases.splice(0).forEach(resolve => resolve());
  await Promise.resolve(); await Promise.resolve();
  releases.splice(0).forEach(resolve => resolve());
  expect(await work).toEqual([0, 2, 4, 6, 8, 10]);
  expect(peak).toBe(4);
});
