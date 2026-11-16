import { oc } from "@orpc/contract"

import {
	GetPublicProfileInputSchema,
	PublicProfileOnlineSchema,
	PublicProfileSchema,
} from "./public-profile.schema.js"

export const publicProfileContract = {
	/**
	 * Anonymous. Answers `NOT_FOUND` with one fixed message for every case where there is no public
	 * page (unknown or malformed id, deleted account, firm ENP, not listed, offers nothing).
	 */
	get: oc
		.route({
			method: "GET",
			path: "/public-profile/{id}",
			summary: "Read the public page of one ENP or lawyer",
			tags: ["Public profile"],
			spec: spec => ({ ...spec, security: [] }),
		})
		.input(GetPublicProfileInputSchema)
		.output(PublicProfileSchema),

	/**
	 * Anonymous. Only `{ isOnline }`, for the badge to poll. Answers the same `NOT_FOUND`, with the
	 * same message, for exactly the ids `get` does (it runs the same eligibility). Has its own,
	 * higher per-IP rate limit so polling never uses up the page's budget.
	 */
	online: oc
		.route({
			method: "GET",
			path: "/public-profile/{id}/online",
			summary: "Read whether one ENP or lawyer is online now",
			tags: ["Public profile"],
			spec: spec => ({ ...spec, security: [] }),
		})
		.input(GetPublicProfileInputSchema)
		.output(PublicProfileOnlineSchema),
}
