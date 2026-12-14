import { oc } from "@orpc/contract"

import {
	AdminPaymongoChildAccountsQuerySchema,
	AdminPaymongoChildEnpInputSchema,
	AdminPaymongoChildLinksSchema,
	AdminSetPaymongoChildLinkInputSchema,
	LinkPaymongoChildAccountInputSchema,
	PaymongoChildAccountLinkStatusSchema,
	PaymongoChildAccountsListSchema,
} from "./paymongo-child-account.schema.js"

const TAGS = ["PayMongo"]

export const paymongoChildAccountContract = {
	status: oc
		.route({
			method: "GET",
			path: "/paymongo-child-account",
			summary: "Get the signed-in ENP's linked PayMongo child account",
			tags: TAGS,
		})
		.output(PaymongoChildAccountLinkStatusSchema),

	link: oc
		.route({
			method: "POST",
			path: "/paymongo-child-account",
			summary: "Link the ENP's PayMongo child account (org id) after checking it with PayMongo",
			tags: TAGS,
		})
		.input(LinkPaymongoChildAccountInputSchema)
		.output(PaymongoChildAccountLinkStatusSchema),

	reverify: oc
		.route({
			method: "POST",
			path: "/paymongo-child-account/reverify",
			summary: "Re-check the ENP's linked PayMongo child account",
			tags: TAGS,
		})
		.output(PaymongoChildAccountLinkStatusSchema),

	unlink: oc
		.route({
			method: "DELETE",
			path: "/paymongo-child-account",
			summary: "Unlink the ENP's PayMongo child account",
			tags: TAGS,
		})
		.output(PaymongoChildAccountLinkStatusSchema),

	adminChildren: oc
		.route({
			method: "GET",
			path: "/admin/paymongo-child-accounts/children",
			summary: "Admin: list activated PayMongo child accounts under Quanby",
			tags: TAGS,
		})
		.input(AdminPaymongoChildAccountsQuerySchema)
		.output(PaymongoChildAccountsListSchema),

	adminLinks: oc
		.route({
			method: "GET",
			path: "/admin/paymongo-child-accounts/links",
			summary: "Admin: list ENPs and their linked PayMongo child accounts",
			tags: TAGS,
		})
		.output(AdminPaymongoChildLinksSchema),

	adminSetLink: oc
		.route({
			method: "POST",
			path: "/admin/paymongo-child-accounts/links",
			summary: "Admin: link a PayMongo child account to an ENP",
			tags: TAGS,
		})
		.input(AdminSetPaymongoChildLinkInputSchema)
		.output(PaymongoChildAccountLinkStatusSchema),

	adminClearLink: oc
		.route({
			method: "DELETE",
			path: "/admin/paymongo-child-accounts/links/{enpUserId}",
			summary: "Admin: unlink an ENP's PayMongo child account",
			tags: TAGS,
		})
		.input(AdminPaymongoChildEnpInputSchema)
		.output(PaymongoChildAccountLinkStatusSchema),

	adminReverify: oc
		.route({
			method: "POST",
			path: "/admin/paymongo-child-accounts/links/{enpUserId}/reverify",
			summary: "Admin: re-check an ENP's linked PayMongo child account",
			tags: TAGS,
		})
		.input(AdminPaymongoChildEnpInputSchema)
		.output(PaymongoChildAccountLinkStatusSchema),
}
