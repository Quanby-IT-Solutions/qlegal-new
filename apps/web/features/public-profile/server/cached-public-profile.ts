import { unstable_cache } from "next/cache"

import { PUBLIC_PROFILE_ID_PATTERN, type PublicProfile } from "@repo/contracts"

import { fetchPublicProfile, type PublicProfileLoad } from "./fetch-public-profile"
import { publicApiBase } from "./public-api-base"
import { publicProfileCacheTag } from "./public-profile-cache-tag"

/** How long a profile is served from the data cache before the backend is asked again. */
export const PUBLIC_PROFILE_REVALIDATE_SECONDS = 60

/** Thrown inside the cache callback so a miss that is not a profile is never stored. */
class NotCached extends Error {
	constructor(readonly load: Exclude<PublicProfileLoad, { status: "ok" }>) {
		super(load.status)
	}
}

/**
 * Only a found profile is cached, keyed by id alone: the value is the allow-listed public shape,
 * identical for every visitor, so nothing session- or visitor-specific can be stored. Not-found,
 * rate-limited and failed loads are never cached: a probe of an unknown id must not grow the
 * cache, and a 429 or a 5xx must not be replayed to other visitors. Online status is live state,
 * so it is stripped before the value is stored (`isOnline` is always false in a cached profile);
 * the page shows the real value through `PublicProfileOnlineBadge`, which reads it uncached. The visitor's forwarded
 * chain is captured by closure, not as a cache argument, so it is spent only on a miss (and so
 * it can not split the cache per visitor).
 */
export async function loadPublicProfileCached(
	id: string,
	forwardedFor: string | null
): Promise<PublicProfileLoad> {
	// A malformed id never reaches the cache or the backend.
	if (!PUBLIC_PROFILE_ID_PATTERN.test(id)) return { status: "not-found" }
	const base = publicApiBase()
	try {
		return await unstable_cache(
			async (): Promise<{ status: "ok"; profile: PublicProfile }> => {
				const loaded = await fetchPublicProfile(id, { base, forwardedFor })
				if (loaded.status !== "ok") throw new NotCached(loaded)
				return { status: "ok", profile: { ...loaded.profile, isOnline: false } }
			},
			["public-profile", base, id],
			// Tagged so a certificate revoke/re-approval can drop it at once (`refresh-public-profile`).
			{ revalidate: PUBLIC_PROFILE_REVALIDATE_SECONDS, tags: [publicProfileCacheTag(id)] }
		)()
	} catch (error) {
		if (error instanceof NotCached) return error.load
		throw error
	}
}
