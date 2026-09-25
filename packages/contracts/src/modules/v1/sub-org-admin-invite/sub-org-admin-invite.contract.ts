import { oc } from "@orpc/contract"

import {
	SubOrgAdminInviteAcceptResultSchema,
	SubOrgAdminInviteAcceptSchema,
	SubOrgAdminInviteCompleteSignupSchema,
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

	completeSignup: oc
		.route({
			method: "POST",
			path: "/sub-org-admin-invite/complete-signup",
			summary:
				"Set a password for a provisioned sub-org admin during normal sign-up (public)",
			tags: ["Sub-org Admin Invite"],
			spec: spec => ({ ...spec, security: [] }),
		})
		.input(SubOrgAdminInviteCompleteSignupSchema)
		.output(SubOrgAdminInviteAcceptResultSchema),
}
