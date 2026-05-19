import { oc } from "@orpc/contract"
import { z } from "zod"

import {
	BootstrapRoleSchema,
	HypervergeTransactionSchema,
	UpdateProfileSchema,
	UserProfileSchema,
} from "./auth-profile.schema.js"

/** Paths avoid `/auth/*` under `/api/v1` — Better Auth owns `/api/v1/auth/*` and would intercept those URLs. */
export const authProfileContract = {
	me: oc
		.route({
			method: "GET",
			path: "/profile/me",
			summary: "Get current user profile",
			tags: ["Auth Profile"],
		})
		.output(UserProfileSchema),

	update: oc
		.route({
			method: "PUT",
			path: "/profile/me",
			summary: "Update current user profile",
			tags: ["Auth Profile"],
		})
		.input(UpdateProfileSchema)
		.output(UserProfileSchema),

	bootstrapRole: oc
		.route({
			method: "POST",
			path: "/profile/me/bootstrap-role",
			summary: "Create ENP or client profile on first sign-in (idempotent if a profile already exists)",
			tags: ["Auth Profile"],
		})
		.input(BootstrapRoleSchema)
		.output(UserProfileSchema),

	identityHistory: oc
		.route({
			method: "GET",
			path: "/profile/identity-history",
			summary: "Get identity verification history (HyperVerge)",
			tags: ["Auth Profile"],
		})
		.output(z.array(HypervergeTransactionSchema)),

	dismissIdentityExpiryNotice: oc
		.route({
			method: "POST",
			path: "/profile/me/identity-expiry-dismiss",
			summary: "Clear post-expiry identity notice flag (ENP; quanby dismissKycExpiryNotice parity)",
			tags: ["Auth Profile"],
		})
		.output(z.object({ ok: z.literal(true) })),
}
