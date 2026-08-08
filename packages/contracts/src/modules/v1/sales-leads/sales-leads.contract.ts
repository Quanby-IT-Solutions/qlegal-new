import { oc } from "@orpc/contract"

import { CreateSalesLeadSchema, SalesLeadSchema } from "./sales-leads.schema.js"

export const salesLeadContract = {
	/**
	 * Submit a Talk to Sales inquiry
	 * POST /sales-leads
	 */
	submit: oc
		.route({
			method: "POST",
			path: "/sales-leads",
			summary: "Submit sales lead",
			description: "Submit a Talk to Sales contact form inquiry",
			tags: ["Sales Leads"],
			spec: spec => ({ ...spec, security: [] }),
		})
		.input(CreateSalesLeadSchema)
		.output(SalesLeadSchema),
}
