import { oc } from "@orpc/contract"

import { GetPublicProfileInputSchema, PublicProfileSchema } from "./public-profile.schema.js"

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
}
