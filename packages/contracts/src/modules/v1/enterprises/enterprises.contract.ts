import { oc } from "@orpc/contract"
import { z } from "zod"

import {
	ClaimEnterpriseEnpInviteResultSchema,
	CreateEnterpriseResultSchema,
	CreateEnterpriseSchema,
	EnterpriseEnpInviteResolveSchema,
	EnterpriseEnpInviteSchema,
	EnterpriseEnpInviteTokenSchema,
	EnterpriseIdSchema,
	EnterpriseListSchema,
	EnterpriseMemberSchema,
	EnterpriseMutationResultSchema,
	MoveEnterpriseSchema,
	RemoveEnterpriseMemberSchema,
	ResendEnterpriseAdminInviteResultSchema,
	SetEnterpriseStatusSchema,
	TransferEnterpriseMemberSchema,
} from "./enterprises.schema.js"

export const enterprisesContract = {
	list: oc
		.route({
			method: "GET",
			path: "/enterprises",
			summary: "List enterprises visible to the caller, including nested sub-enterprises",
			tags: ["Enterprises"],
		})
		.output(EnterpriseListSchema),

	create: oc
		.route({
			method: "POST",
			path: "/enterprises",
			summary: "Create a root enterprise or a sub-enterprise and invite its admin",
			tags: ["Enterprises"],
		})
		.input(CreateEnterpriseSchema)
		.output(CreateEnterpriseResultSchema),

	move: oc
		.route({
			method: "POST",
			path: "/enterprises/move",
			summary: "Move an enterprise under another enterprise, or to the root",
			tags: ["Enterprises"],
		})
		.input(MoveEnterpriseSchema)
		.output(EnterpriseMutationResultSchema),

	setStatus: oc
		.route({
			method: "POST",
			path: "/enterprises/status",
			summary: "Activate, suspend, or archive an enterprise",
			tags: ["Enterprises"],
		})
		.input(SetEnterpriseStatusSchema)
		.output(EnterpriseMutationResultSchema),

	resendAdminInvite: oc
		.route({
			method: "POST",
			path: "/enterprises/admin-invite/resend",
			summary: "Resend the set-password invite for an enterprise admin",
			tags: ["Enterprises"],
		})
		.input(EnterpriseIdSchema)
		.output(ResendEnterpriseAdminInviteResultSchema),

	listMembers: oc
		.route({
			method: "GET",
			path: "/enterprises/{id}/members",
			summary: "List ENPs assigned to an enterprise",
			tags: ["Enterprises"],
		})
		.input(EnterpriseIdSchema)
		.output(z.array(EnterpriseMemberSchema)),

	transferMember: oc
		.route({
			method: "POST",
			path: "/enterprises/members/transfer",
			summary: "Assign an existing ENP to an enterprise",
			tags: ["Enterprises"],
		})
		.input(TransferEnterpriseMemberSchema)
		.output(EnterpriseMutationResultSchema),

	removeMember: oc
		.route({
			method: "POST",
			path: "/enterprises/members/remove",
			summary: "Remove an ENP from an enterprise",
			tags: ["Enterprises"],
		})
		.input(RemoveEnterpriseMemberSchema)
		.output(EnterpriseMutationResultSchema),

	ensureEnpInvite: oc
		.route({
			method: "POST",
			path: "/enterprises/enp-invite",
			summary: "Get or create the reusable ENP join link for an enterprise",
			tags: ["Enterprises"],
		})
		.input(EnterpriseIdSchema)
		.output(EnterpriseEnpInviteSchema),

	resolveEnpInvite: oc
		.route({
			method: "GET",
			path: "/enterprises/enp-invite/{token}",
			summary: "Resolve an enterprise ENP join link (public)",
			tags: ["Enterprises"],
			spec: spec => ({ ...spec, security: [] }),
		})
		.input(EnterpriseEnpInviteTokenSchema)
		.output(EnterpriseEnpInviteResolveSchema),

	claimEnpInvite: oc
		.route({
			method: "POST",
			path: "/enterprises/enp-invite/claim",
			summary: "Join an enterprise as the signed-in ENP",
			tags: ["Enterprises"],
		})
		.input(EnterpriseEnpInviteTokenSchema)
		.output(ClaimEnterpriseEnpInviteResultSchema),
}
