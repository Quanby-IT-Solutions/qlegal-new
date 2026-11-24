import { oc } from "@orpc/contract"

import {
	AccountSessionListSchema,
	RevokeAccountSessionInputSchema,
	RevokeAccountSessionResultSchema,
	RevokeOtherAccountSessionsResultSchema,
} from "./account-sessions.schema.js"

/** T-008 §4A.3: own sessions only (the caller's user id comes from the session). */
export const accountSessionsContract = {
	list: oc
		.route({
			method: "GET",
			path: "/account/sessions",
			summary: "List your own sign-in sessions",
			tags: ["Account"],
		})
		.output(AccountSessionListSchema),

	revoke: oc
		.route({
			method: "POST",
			path: "/account/sessions/revoke",
			summary: "Sign out one of your other sessions",
			tags: ["Account"],
		})
		.input(RevokeAccountSessionInputSchema)
		.output(RevokeAccountSessionResultSchema),

	revokeOthers: oc
		.route({
			method: "POST",
			path: "/account/sessions/revoke-others",
			summary: "Sign out all your other sessions",
			tags: ["Account"],
		})
		.output(RevokeOtherAccountSessionsResultSchema),
}
