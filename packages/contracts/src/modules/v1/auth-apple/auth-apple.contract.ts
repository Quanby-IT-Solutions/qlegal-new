import { oc } from "@orpc/contract"
import { z } from "zod"

import { AppleAuthorizationInputSchema } from "./auth-apple.schema.js"

export const authAppleContract = {
	storeAuthorization: oc
		.route({
			method: "POST",
			path: "/auth-apple/authorization",
			successStatus: 204,
			summary: "Exchange Apple's one-time authorization code and keep the refresh token",
			tags: ["Auth"],
		})
		.input(AppleAuthorizationInputSchema)
		.output(z.void()),
}
