/**
 * Fair ordering for professionals the directory has nothing to rank by.
 *
 * The directory query has no `ORDER BY`, and `rating` / `reviewCount` are returned as zero
 * for everyone because no ratings are stored server-side yet. So every tie in the sort fell
 * through to whatever order Postgres happened to return, and `toSorted` is stable — meaning
 * one arbitrary row order decided who appears first, for every client, forever. Whoever sat
 * early in the table collected every impression.
 *
 * Until there is something real to rank on, the fair answer is to give equal exposure rather
 * than to pick a winner by accident. Each professional gets a hash of their id and a seed;
 * ordering by that hash is an arbitrary but *even* shuffle, and changing the seed reshuffles.
 *
 * The seed is one viewer for one day. Fixed per viewer so the list cannot rearrange under
 * someone comparing two profiles or paging through results, and fixed per day so exposure
 * rotates between professionals over time instead of settling.
 *
 * None of this ranks by quality — it cannot, because quality is not measured. When ratings
 * exist server-side this becomes the tiebreaker beneath them, not the ordering itself.
 */

const VIEWER_STORAGE_KEY = "qlegal.directory-rotation-viewer"

/** An opaque per-browser id. Not an identity — it exists only to vary the shuffle. */
function viewerKey(): string {
	if (typeof window === "undefined") return "server"
	try {
		const existing = window.localStorage.getItem(VIEWER_STORAGE_KEY)
		if (existing) return existing
		const next =
			typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
				? crypto.randomUUID()
				: `${Date.now().toString(36)}${Math.floor(Math.random() * 1e9).toString(36)}`
		window.localStorage.setItem(VIEWER_STORAGE_KEY, next)
		return next
	} catch {
		// Private browsing and blocked storage: everyone shares the day's order, which still
		// rotates daily. A directory that throws is worse than one that rotates in step.
		return "anon"
	}
}

/** Read once per mount — re-reading mid-session would reshuffle the list under the reader. */
export function directoryRotationSeed(now: Date = new Date()): string {
	return `${now.toISOString().slice(0, 10)}:${viewerKey()}`
}

/**
 * FNV-1a over `seed:id`, finished with a murmur3 avalanche. Same pair always gives the same
 * number, so one viewer's order holds all day; a different seed spreads the same ids to
 * different places.
 *
 * The avalanche is not decoration. Ids here differ only in their last few characters, and
 * raw FNV-1a leaves that similarity in the low bits — so the same professionals kept sorting
 * early whatever the seed. Measured over 20k viewer-days with 40 professionals, first place
 * went to one of them between 0.63% and 7.31% of the time against an even 2.50%. With the
 * finalizer that band is 2.19% to 2.72%. Without it this function would have replaced a
 * fixed bias with a subtler one.
 */
export function rotationRank(id: string, seed: string): number {
	const input = `${seed}:${id}`
	let hash = 2166136261
	for (let i = 0; i < input.length; i++) {
		hash ^= input.charCodeAt(i)
		hash = Math.imul(hash, 16777619)
	}
	hash ^= hash >>> 16
	hash = Math.imul(hash, 2246822507)
	hash ^= hash >>> 13
	hash = Math.imul(hash, 3266489909)
	hash ^= hash >>> 16
	return hash >>> 0
}

/** Rank by id, computed once per list rather than on every comparator call. */
export function rotationRanks(ids: string[], seed: string): Map<string, number> {
	return new Map(ids.map(id => [id, rotationRank(id, seed)]))
}
