/**
 * Short in-process TTL cache for IP reputation lookups.
 *
 * Both providers are quota-limited — ip-api's unkeyed free tier allows 45 req/min
 * and proxycheck bills per day — while a single `verifyLocation` fires two lookups
 * (four when `ipPathMismatch` is set) and `checkVpn` fires two more. Exhausting a
 * quota makes the providers fail open mid-session, so the same handset flips
 * between blocked and allowed on consecutive attempts. Caching per IP keeps one
 * lobby visit on one verdict.
 *
 * Deliberately per-process and unbounded-in-time-only: entries expire by TTL and
 * are swept on write, so a long-lived container cannot accumulate stale IPs.
 */
const DEFAULT_TTL_MS = 10 * 60_000

interface CacheEntry<T> {
	value: T
	expiresAt: number
}

export interface IpReputationCache<T> {
	/** Resolve `ip` from cache, else run `load` and cache a cacheable result. */
	resolve(ip: string, load: () => Promise<T>): Promise<T>
	clear(): void
}

/**
 * `isCacheable` keeps failures out of the cache: a rate-limited or errored lookup
 * returns `checked: false`, and caching that would hold the weakened verdict for
 * the whole TTL instead of retrying on the next attempt.
 */
export function createIpReputationCache<T>(options: {
	isCacheable: (value: T) => boolean
	ttlMs?: number
}): IpReputationCache<T> {
	const ttlMs = options.ttlMs ?? DEFAULT_TTL_MS
	const entries = new Map<string, CacheEntry<T>>()
	const inFlight = new Map<string, Promise<T>>()

	const sweep = (now: number): void => {
		for (const [key, entry] of entries) {
			if (entry.expiresAt <= now) entries.delete(key)
		}
	}

	return {
		async resolve(ip: string, load: () => Promise<T>): Promise<T> {
			const now = Date.now()
			const hit = entries.get(ip)
			if (hit && hit.expiresAt > now) return hit.value

			// Coalesce concurrent lookups for the same IP — `verifyLocation` issues
			// both provider calls for one address in parallel.
			const pending = inFlight.get(ip)
			if (pending) return pending

			const promise = load()
				.then(value => {
					if (options.isCacheable(value)) {
						sweep(Date.now())
						entries.set(ip, { value, expiresAt: Date.now() + ttlMs })
					}
					return value
				})
				.finally(() => {
					inFlight.delete(ip)
				})

			inFlight.set(ip, promise)
			return promise
		},

		clear(): void {
			entries.clear()
			inFlight.clear()
		},
	}
}
