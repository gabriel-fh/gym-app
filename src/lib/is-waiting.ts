/**
 * True while a screen has nothing to show yet and something may still come. A query's own
 * `isLoading` is false until its fetch starts, so while the saved cache and the account were
 * still being read the screens fell through to their empty state on opening. Waiting on a
 * network that is not there is not loading: that is the offline state, which has its words.
 */
export function isWaiting(query: { isPending: boolean; fetchStatus: string }): boolean {
  return query.isPending && query.fetchStatus !== 'paused';
}
