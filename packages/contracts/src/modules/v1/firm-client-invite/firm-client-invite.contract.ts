import { oc } from "@orpc/contract"

import {
	FirmClientInviteAcceptResultSchema,
	FirmClientInviteAcceptSchema,
	FirmClientInviteResolveSchema,
	FirmClientInviteTokenParamSchema,
	FirmClientJoinLinkSchema,
} from "./firm-client-invite.schema.js"

export const firmClientInviteContract = {
	ensureJoinLink: oc
		.route({
			method: "GET",
			path: "/enp/firm-client-join-link",
			summary: "Get or create the reusable client join QR for this law firm",
			tags: ["Firm Client Invite"],
		})
		.output(FirmClientJoinLinkSchema),

	resolve: oc
		.route({
			method: "GET",
			path: "/firm-client-invite/{token}",
			summary: "Resolve a firm client invite (public)",
			tags: ["Firm Client Invite"],
			spec: spec => ({ ...spec, security: [] }),
		})
		.input(FirmClientInviteTokenParamSchema)
		.output(FirmClientInviteResolveSchema),

	accept: oc
		.route({
			method: "POST",
			path: "/firm-client-invite/accept",
			summary: "Accept a firm client invite (public)",
			tags: ["Firm Client Invite"],
			spec: spec => ({ ...spec, security: [] }),
		})
		.input(FirmClientInviteAcceptSchema)
		.output(FirmClientInviteAcceptResultSchema),
}
