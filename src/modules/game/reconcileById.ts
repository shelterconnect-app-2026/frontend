/** Keep runtime objects attached to dog IDs, even if a refreshed page inserts, removes or reorders dogs. */
export function reconcileById<T>(
  previousIds: string[], previous: T[], nextIds: string[], create: (index: number) => T,
): T[] {
  const existing = new Map(previousIds.map((id, index) => [id, previous[index]]));
  return nextIds.map((id, index) => existing.get(id) ?? create(index));
}
