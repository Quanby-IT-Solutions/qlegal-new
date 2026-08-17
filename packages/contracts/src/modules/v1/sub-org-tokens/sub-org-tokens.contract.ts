import { oc } from "@orpc/contract"

import {
	CreateEnpTokenGrantRequestInputSchema,
	CreateSubOrgTokenAllocationInputSchema,
	DecideEnpTokenGrantInputSchema,
	DirectEnpTokenGrantInputSchema,
	EnpTokenGrantRequestSchema,
	GetSubOrgTokenAllocationPayStatusInputSchema,
	ListEnpTokenGrantRequestsResultSchema,
	ListSubOrgTokenAllocationsInputSchema,
	ListSubOrgTokenAllocationsResultSchema,
	ListSubOrgTokenMembersResultSchema,
	PaySubOrgTokenAllocationInputSchema,
	PaySubOrgTokenAllocationResultSchema,
	QuoteSubOrgTokenAllocationInputSchema,
	RejectSubOrgTokenAllocationInputSchema,
	SubOrgTokenAllocationPayStatusSchema,
	SubOrgTokenAllocationRequestSchema,
	SubOrgTokenGrantResultSchema,
	SubOrgTokenPaymentBrandsSchema,
	SubOrgTokenPoolSchema,
} from "./sub-org-tokens.schema.js"

export const subOrgTokensContract = {
	listAllocations: oc
		.route({
			method: "GET",
			path: "/sub-org-tokens/allocations",
			summary: "List sub-org token allocation requests (superadmin)",
			tags: ["Sub-org Tokens"],
		})
		.input(ListSubOrgTokenAllocationsInputSchema)
		.output(ListSubOrgTokenAllocationsResultSchema),

	quoteAllocation: oc
		.route({
			method: "POST",
			path: "/sub-org-tokens/allocations/quote",
			summary: "Set the PHP price for a pending allocation request (superadmin)",
			tags: ["Sub-org Tokens"],
		})
		.input(QuoteSubOrgTokenAllocationInputSchema)
		.output(SubOrgTokenAllocationRequestSchema),

	rejectAllocation: oc
		.route({
			method: "POST",
			path: "/sub-org-tokens/allocations/reject",
			summary: "Reject a pending or quoted allocation request (superadmin)",
			tags: ["Sub-org Tokens"],
		})
		.input(RejectSubOrgTokenAllocationInputSchema)
		.output(SubOrgTokenAllocationRequestSchema),

	getPool: oc
		.route({
			method: "GET",
			path: "/sub-org-tokens/pool",
			summary: "Get the sub-org token inventory for the signed-in sub-org admin",
			tags: ["Sub-org Tokens"],
		})
		.output(SubOrgTokenPoolSchema),

	createAllocation: oc
		.route({
			method: "POST",
			path: "/sub-org-tokens/allocations",
			summary: "Request tokens from superadmin (sub-org admin)",
			tags: ["Sub-org Tokens"],
		})
		.input(CreateSubOrgTokenAllocationInputSchema)
		.output(SubOrgTokenAllocationRequestSchema),

	listPaymentBrands: oc
		.route({
			method: "GET",
			path: "/sub-org-tokens/payment-brands",
			summary: "List AltPayNet brands for paying a quoted allocation",
			tags: ["Sub-org Tokens"],
		})
		.output(SubOrgTokenPaymentBrandsSchema),

	payAllocation: oc
		.route({
			method: "POST",
			path: "/sub-org-tokens/allocations/pay",
			summary: "Pay a quoted allocation via AltPayNet (sub-org admin)",
			tags: ["Sub-org Tokens"],
		})
		.input(PaySubOrgTokenAllocationInputSchema)
		.output(PaySubOrgTokenAllocationResultSchema),

	getPayStatus: oc
		.route({
			method: "GET",
			path: "/sub-org-tokens/allocations/pay/{paymentIntentId}",
			summary: "Get allocation payment status (optional TLPE sync)",
			tags: ["Sub-org Tokens"],
		})
		.input(GetSubOrgTokenAllocationPayStatusInputSchema)
		.output(SubOrgTokenAllocationPayStatusSchema),

	listGrantQueue: oc
		.route({
			method: "GET",
			path: "/sub-org-tokens/grants",
			summary: "List pending ENP token grant requests for this sub-org",
			tags: ["Sub-org Tokens"],
		})
		.output(ListEnpTokenGrantRequestsResultSchema),

	listMembers: oc
		.route({
			method: "GET",
			path: "/sub-org-tokens/members",
			summary: "List ENP members and their token balances for this sub-org",
			tags: ["Sub-org Tokens"],
		})
		.output(ListSubOrgTokenMembersResultSchema),

	approveGrant: oc
		.route({
			method: "POST",
			path: "/sub-org-tokens/grants/approve",
			summary: "Approve an ENP grant and transfer tokens from the sub-org inventory",
			tags: ["Sub-org Tokens"],
		})
		.input(DecideEnpTokenGrantInputSchema)
		.output(SubOrgTokenGrantResultSchema),

	rejectGrant: oc
		.route({
			method: "POST",
			path: "/sub-org-tokens/grants/reject",
			summary: "Reject an ENP token grant request",
			tags: ["Sub-org Tokens"],
		})
		.input(DecideEnpTokenGrantInputSchema)
		.output(EnpTokenGrantRequestSchema),

	directGrant: oc
		.route({
			method: "POST",
			path: "/sub-org-tokens/grants/direct",
			summary: "Grant tokens directly to a member ENP from the sub-org inventory",
			tags: ["Sub-org Tokens"],
		})
		.input(DirectEnpTokenGrantInputSchema)
		.output(SubOrgTokenGrantResultSchema),

	createEnpGrantRequest: oc
		.route({
			method: "POST",
			path: "/sub-org-tokens/enp/requests",
			summary: "Request tokens from the sub-org admin (firm ENP)",
			tags: ["Sub-org Tokens"],
		})
		.input(CreateEnpTokenGrantRequestInputSchema)
		.output(EnpTokenGrantRequestSchema),

	listMyEnpGrantRequests: oc
		.route({
			method: "GET",
			path: "/sub-org-tokens/enp/requests",
			summary: "List the signed-in ENP's token grant requests",
			tags: ["Sub-org Tokens"],
		})
		.output(ListEnpTokenGrantRequestsResultSchema),
}
