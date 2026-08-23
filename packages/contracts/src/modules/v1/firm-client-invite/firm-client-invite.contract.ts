import { oc } from "@orpc/contract"
import { z } from "zod"

import {
	FirmClientInviteAcceptResultSchema,
	FirmClientInviteAcceptSchema,
	FirmClientInviteResolveSchema,
	FirmClientInviteTokenParamSchema,
	FirmClientJoinLinkSchema,
	FirmClientLeaveOrganizationResultSchema,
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

	leaveOrganization: oc
		.route({
			method: "POST",
			path: "/client/firm-membership/leave",
			summary: "Leave the current law firm organization (client accounts only)",
			tags: ["Firm Client Invite"],
		})
		.input(z.object({}).default({}))
		.output(FirmClientLeaveOrganizationResultSchema),
}
