import { oc } from "@orpc/contract"
import { z } from "zod"

import {
	HypervergeTransactionSchema,
	UpdateProfileSchema,
	UserProfileSchema,
} from "./auth-profile.schema.js"

export const authProfileContract = {
	me: oc
		.route({
			method: "GET",
			path: "/auth/profile/me",
			summary: "Get current user profile",
			tags: ["Auth Profile"],
		})
		.output(UserProfileSchema),

	update: oc
		.route({
			method: "PUT",
			path: "/auth/profile/me",
			summary: "Update current user profile",
			tags: ["Auth Profile"],
		})
		.input(UpdateProfileSchema)
		.output(UserProfileSchema),

	identityHistory: oc
		.route({
			method: "GET",
			path: "/auth/profile/identity-history",
			summary: "Get identity verification history (HyperVerge)",
			tags: ["Auth Profile"],
		})
		.output(z.array(HypervergeTransactionSchema)),
}
