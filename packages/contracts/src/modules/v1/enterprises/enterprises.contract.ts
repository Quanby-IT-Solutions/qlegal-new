import { oc } from "@orpc/contract"
import { z } from "zod"

import {
	CreateEnterpriseLinkInviteSchema,
	EnterpriseBookingListSchema,
	EnterpriseClientInviteIdSchema,
	EnterpriseClientJoinLinkInputSchema,
	EnterpriseClientJoinLinkSchema,
	EnterpriseClientMutationResultSchema,
	EnterpriseClientSchema,
	EnterpriseLinkDecisionResultSchema,
	EnterpriseLinkImpactInputSchema,
	EnterpriseLinkImpactSchema,
	EnterpriseLinkInviteIdSchema,
	EnterpriseLinkInviteResolveSchema,
	EnterpriseLinkInviteSchema,
	EnterpriseLinkTokenSchema,
	EnterpriseUnlinkResultSchema,
	EnterpriseUnlinkSchema,
	InviteEnterpriseClientSchema,
	ListEnterpriseBookingsInputSchema,
	RemoveEnterpriseClientSchema,
} from "./enterprise-network.schema.js"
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
	TransferEnterpriseMemberResultSchema,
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
			summary:
				"Assign an ENP to an enterprise (independent or in-tree ENPs move now; others get a consent link)",
			tags: ["Enterprises"],
		})
		.input(TransferEnterpriseMemberSchema)
		.output(TransferEnterpriseMemberResultSchema),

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

	// --- T-014: enterprise clients -------------------------------------------------------------

	listClients: oc
		.route({
			method: "GET",
			path: "/enterprises/{id}/clients",
			summary: "List an enterprise's clients and client invites",
			tags: ["Enterprises"],
		})
		.input(EnterpriseIdSchema)
		.output(z.array(EnterpriseClientSchema)),

	inviteClient: oc
		.route({
			method: "POST",
			path: "/enterprises/clients/invite",
			summary: "Invite a client to an enterprise by email (they accept with the emailed link)",
			tags: ["Enterprises"],
		})
		.input(InviteEnterpriseClientSchema)
		.output(EnterpriseClientMutationResultSchema),

	resendClientInvite: oc
		.route({
			method: "POST",
			path: "/enterprises/clients/resend",
			summary: "Resend a client invite with a fresh link",
			tags: ["Enterprises"],
		})
		.input(EnterpriseClientInviteIdSchema)
		.output(EnterpriseClientMutationResultSchema),

	revokeClientInvite: oc
		.route({
			method: "POST",
			path: "/enterprises/clients/revoke",
			summary: "Revoke a pending client invite",
			tags: ["Enterprises"],
		})
		.input(EnterpriseClientInviteIdSchema)
		.output(EnterpriseClientMutationResultSchema),

	removeClient: oc
		.route({
			method: "POST",
			path: "/enterprises/clients/remove",
			summary: "Remove a client from an enterprise (open jobs keep their workspace)",
			tags: ["Enterprises"],
		})
		.input(RemoveEnterpriseClientSchema)
		.output(EnterpriseClientMutationResultSchema),

	clientJoinLink: oc
		.route({
			method: "POST",
			path: "/enterprises/client-join-link",
			summary: "Get or rotate the enterprise client join link / QR",
			tags: ["Enterprises"],
		})
		.input(EnterpriseClientJoinLinkInputSchema)
		.output(EnterpriseClientJoinLinkSchema),

	// --- T-014: linking a department under a company --------------------------------------------

	linkImpact: oc
		.route({
			method: "GET",
			path: "/enterprises/{id}/link-impact",
			summary: "Preview who gains or loses notaries if this enterprise changes parent",
			tags: ["Enterprises"],
		})
		.input(EnterpriseLinkImpactInputSchema)
		.output(EnterpriseLinkImpactSchema),

	unlink: oc
		.route({
			method: "POST",
			path: "/enterprises/unlink",
			summary: "Make an enterprise a root (platform admin, parent release, or child leave)",
			tags: ["Enterprises"],
		})
		.input(EnterpriseUnlinkSchema)
		.output(EnterpriseUnlinkResultSchema),

	listLinkInvites: oc
		.route({
			method: "GET",
			path: "/enterprises/{id}/link-invites",
			summary: "List department link invites sent by this enterprise",
			tags: ["Enterprises"],
		})
		.input(EnterpriseIdSchema)
		.output(z.array(EnterpriseLinkInviteSchema)),

	createLinkInvite: oc
		.route({
			method: "POST",
			path: "/enterprises/link-invites",
			summary: "Invite a root enterprise's admin (by email) to link it under this enterprise",
			tags: ["Enterprises"],
		})
		.input(CreateEnterpriseLinkInviteSchema)
		.output(EnterpriseLinkInviteSchema),

	resendLinkInvite: oc
		.route({
			method: "POST",
			path: "/enterprises/link-invites/resend",
			summary: "Resend a department link invite with a fresh link",
			tags: ["Enterprises"],
		})
		.input(EnterpriseLinkInviteIdSchema)
		.output(EnterpriseLinkInviteSchema),

	cancelLinkInvite: oc
		.route({
			method: "POST",
			path: "/enterprises/link-invites/cancel",
			summary: "Cancel a pending department link invite",
			tags: ["Enterprises"],
		})
		.input(EnterpriseLinkInviteIdSchema)
		.output(EnterpriseLinkInviteSchema),

	resolveLinkInvite: oc
		.route({
			method: "GET",
			path: "/enterprise-link-invite/{token}",
			summary: "Resolve a department link invite for the signed-in department owner",
			tags: ["Enterprises"],
		})
		.input(EnterpriseLinkTokenSchema)
		.output(EnterpriseLinkInviteResolveSchema),

	acceptLinkInvite: oc
		.route({
			method: "POST",
			path: "/enterprise-link-invite/accept",
			summary: "Accept a department link invite (signed-in owner of a root enterprise)",
			tags: ["Enterprises"],
		})
		.input(EnterpriseLinkTokenSchema)
		.output(EnterpriseLinkDecisionResultSchema),

	declineLinkInvite: oc
		.route({
			method: "POST",
			path: "/enterprise-link-invite/decline",
			summary: "Decline a department link invite",
			tags: ["Enterprises"],
		})
		.input(EnterpriseLinkTokenSchema)
		.output(EnterpriseLinkDecisionResultSchema),

	// --- T-014: enterprise admin bookings --------------------------------------------------------

	listBookings: oc
		.route({
			method: "GET",
			path: "/enterprises/bookings",
			summary:
				"Bookings for an enterprise admin (department admins: their notaries' pool bookings, booking fields only)",
			tags: ["Enterprises"],
		})
		.input(ListEnterpriseBookingsInputSchema)
		.output(EnterpriseBookingListSchema),
}
