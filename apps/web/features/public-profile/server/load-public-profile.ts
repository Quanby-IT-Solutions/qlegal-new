import "server-only"

import { cache } from "react"
import { headers } from "next/headers"

import { loadPublicProfileCached } from "./cached-public-profile"
import { forwardedForChain, type PublicProfileLoad } from "./fetch-public-profile"

export type { PublicProfileLoad } from "./fetch-public-profile"

/**
 * One load per render pass, shared by `generateMetadata`, the page and the share card, and served
 * from the data cache for `PUBLIC_PROFILE_REVALIDATE_SECONDS`. The session stays out of this: the
 * page reads it separately and stays dynamic.
 */
export const loadPublicProfile = cache(async (id: string): Promise<PublicProfileLoad> => {
	return loadPublicProfileCached(id, forwardedForChain(await headers()))
})
