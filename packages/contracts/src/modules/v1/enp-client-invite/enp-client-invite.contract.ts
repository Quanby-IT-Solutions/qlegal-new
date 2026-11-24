import { oc } from "@orpc/contract"

import {
	EnpClientInviteAcceptResultSchema,
	EnpClientInviteAcceptSchema,
	EnpClientInviteResolveSchema,
	EnpClientInviteTokenParamSchema,
	EnpClientJoinLinkSchema,
} from "./enp-client-invite.schema.js"

export const enpClientInviteContract = {
	ensureJoinLink: oc
		.route({
			method: "GET",
			path: "/enp/client-join-link",
			summary: "Get or create the reusable client upload QR for an independent ENP",
			tags: ["ENP Client Invite"],
		})
		.output(EnpClientJoinLinkSchema),

	resolve: oc
		.route({
			method: "GET",
			path: "/enp-client-invite/{token}",
			summary: "Resolve an independent ENP client invite (public)",
			tags: ["ENP Client Invite"],
			spec: spec => ({ ...spec, security: [] }),
		})
		.input(EnpClientInviteTokenParamSchema)
		.output(EnpClientInviteResolveSchema),

	accept: oc
		.route({
			method: "POST",
			path: "/enp-client-invite/accept",
			summary:
				"Signed-in client joins an independent ENP directory via invite token (idempotent)",
			tags: ["ENP Client Invite"],
		})
		.input(EnpClientInviteAcceptSchema)
		.output(EnpClientInviteAcceptResultSchema),
}
