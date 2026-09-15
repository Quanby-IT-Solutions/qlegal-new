import { oc } from "@orpc/contract"

import {
	DoconchainInviteResolveSchema,
	DoconchainInviteSubmitResultSchema,
	DoconchainInviteSubmitSchema,
	DoconchainInviteTokenParamSchema,
} from "./doconchain-invite.schema.js"

export const doconchainInviteContract = {
	resolve: oc
		.route({
			method: "GET",
			path: "/doconchain-invite/{token}",
			summary: "Resolve a DocOnChain sub-org invite token (public)",
			tags: ["DocOnChain Invite"],
			spec: spec => ({ ...spec, security: [] }),
		})
		.input(DoconchainInviteTokenParamSchema)
		.output(DoconchainInviteResolveSchema),

	submit: oc
		.route({
			method: "POST",
			path: "/doconchain-invite/submit",
			summary: "Submit DocOnChain sub-org invite onboarding form (public)",
			tags: ["DocOnChain Invite"],
			spec: spec => ({ ...spec, security: [] }),
		})
		.input(DoconchainInviteSubmitSchema)
		.output(DoconchainInviteSubmitResultSchema),
}
