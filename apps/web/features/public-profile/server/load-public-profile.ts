import "server-only"

import { cache } from "react"
import { headers } from "next/headers"

import {
	fetchPublicProfile,
	visitorForwardedFor,
	type PublicProfileLoad,
} from "./fetch-public-profile"
import { publicApiBase } from "./public-api-base"

export type { PublicProfileLoad } from "./fetch-public-profile"

/** One request per render pass, shared by `generateMetadata` and the page. */
export const loadPublicProfile = cache(async (id: string): Promise<PublicProfileLoad> => {
	const forwardedFor = visitorForwardedFor(await headers())
	return fetchPublicProfile(id, { base: publicApiBase(), forwardedFor })
})
