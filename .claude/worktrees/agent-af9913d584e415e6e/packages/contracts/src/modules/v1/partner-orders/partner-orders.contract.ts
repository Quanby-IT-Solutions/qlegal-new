import { oc } from "@orpc/contract"

import { CreatePartnerOrderSchema, PartnerOrderSchema } from "./partner-orders.schema.js"

export const partnerOrderContract = {
	/**
	 * Submit a Quanby Legal partner order form
	 * POST /partner-orders
	 */
	submit: oc
		.route({
			method: "POST",
			path: "/partner-orders",
			summary: "Submit partner order",
			description: "Submit a Quanby Legal Order Form from the public partner order page",
			tags: ["Partner Orders"],
			spec: spec => ({ ...spec, security: [] }),
		})
		.input(CreatePartnerOrderSchema)
		.output(PartnerOrderSchema),
}
