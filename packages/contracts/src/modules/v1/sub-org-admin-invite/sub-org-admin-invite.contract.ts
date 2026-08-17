import { oc } from "@orpc/contract"

import {
	SubOrgAdminInviteAcceptResultSchema,
	SubOrgAdminInviteAcceptSchema,
	SubOrgAdminInviteResolveSchema,
	SubOrgAdminInviteTokenParamSchema,
} from "./sub-org-admin-invite.schema.js"

export const subOrgAdminInviteContract = {
	resolve: oc
		.route({
			method: "GET",
			path: "/sub-org-admin-invite/{token}",
			summary: "Resolve a sub-org admin set-password invite (public)",
			tags: ["Sub-org Admin Invite"],
			spec: spec => ({ ...spec, security: [] }),
		})
		.input(SubOrgAdminInviteTokenParamSchema)
		.output(SubOrgAdminInviteResolveSchema),

	accept: oc
		.route({
			method: "POST",
			path: "/sub-org-admin-invite/accept",
			summary: "Accept a sub-org admin invite and set a password (public)",
			tags: ["Sub-org Admin Invite"],
			spec: spec => ({ ...spec, security: [] }),
		})
		.input(SubOrgAdminInviteAcceptSchema)
		.output(SubOrgAdminInviteAcceptResultSchema),
}
