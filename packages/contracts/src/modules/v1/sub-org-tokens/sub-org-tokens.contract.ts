import { oc } from "@orpc/contract"

import {
	ApproveSubOrgTokenAllocationInputSchema,
	CreateEnpTokenGrantRequestInputSchema,
	CreateSubOrgRestockPurchaseInputSchema,
	CreateSubOrgRestockPurchaseResultSchema,
	CreateSubOrgTokenAllocationInputSchema,
	CreditSubOrgTokensInputSchema,
	CreditSubOrgTokensResultSchema,
	DecideEnpTokenGrantInputSchema,
	DirectEnpTokenGrantInputSchema,
	EnpTokenGrantRequestSchema,
	GetSubOrgRestockPurchaseStatusInputSchema,
	ListEnpTokenGrantRequestsResultSchema,
	ListSubOrgTokenAllocationsInputSchema,
	ListSubOrgTokenAllocationsResultSchema,
	ListSubOrgTokenMembersResultSchema,
	RejectSubOrgTokenAllocationInputSchema,
	SubOrgRestockPaymentBrandsSchema,
	SubOrgRestockPurchaseStatusSchema,
	SubOrgTokenAllocationRequestSchema,
	SubOrgTokenGrantResultSchema,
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

	approveAllocation: oc
		.route({
			method: "POST",
			path: "/sub-org-tokens/allocations/approve",
			summary: "Approve a pending allocation and transfer tokens from NotarioPH (superadmin)",
			tags: ["Sub-org Tokens"],
		})
		.input(ApproveSubOrgTokenAllocationInputSchema)
		.output(SubOrgTokenAllocationRequestSchema),

	rejectAllocation: oc
		.route({
			method: "POST",
			path: "/sub-org-tokens/allocations/reject",
			summary: "Reject a pending allocation request (superadmin)",
			tags: ["Sub-org Tokens"],
		})
		.input(RejectSubOrgTokenAllocationInputSchema)
		.output(SubOrgTokenAllocationRequestSchema),

	creditSubOrgTokens: oc
		.route({
			method: "POST",
			path: "/sub-org-tokens/credit",
			summary:
				"Credit a sub-org inventory from the NotarioPH pool after offline bank transfer (superadmin)",
			tags: ["Sub-org Tokens"],
		})
		.input(CreditSubOrgTokensInputSchema)
		.output(CreditSubOrgTokensResultSchema),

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
			summary:
				"Deprecated: firm admins no longer request tokens in-app (use bank transfer or AltPayNet restock)",
			tags: ["Sub-org Tokens"],
		})
		.input(CreateSubOrgTokenAllocationInputSchema)
		.output(SubOrgTokenAllocationRequestSchema),

	listRestockPaymentBrands: oc
		.route({
			method: "GET",
			path: "/sub-org-tokens/restock/payment-brands",
			summary: "List AltPayNet TLPE brands for firm inventory restock",
			tags: ["Sub-org Tokens"],
		})
		.output(SubOrgRestockPaymentBrandsSchema),

	createRestockPurchase: oc
		.route({
			method: "POST",
			path: "/sub-org-tokens/restock/purchase",
			summary: "Start AltPayNet checkout to restock firm Qredit inventory",
			tags: ["Sub-org Tokens"],
		})
		.input(CreateSubOrgRestockPurchaseInputSchema)
		.output(CreateSubOrgRestockPurchaseResultSchema),

	getRestockPurchaseStatus: oc
		.route({
			method: "GET",
			path: "/sub-org-tokens/restock/purchase/{paymentIntentId}",
			summary: "Get firm restock payment status (optional TLPE sync)",
			tags: ["Sub-org Tokens"],
		})
		.input(GetSubOrgRestockPurchaseStatusInputSchema)
		.output(SubOrgRestockPurchaseStatusSchema),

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
