import { oc } from "@orpc/contract"

import {
	CreateEnpPartnerApplicationSchema,
	EnpPartnerApplicationSchema,
} from "./enp-partner-applications.schema.js"

export const enpPartnerApplicationContract = {
	/**
	 * Submit an ENP Partner Network application
	 * POST /enp-partner-applications
	 */
	submit: oc
		.route({
			method: "POST",
			path: "/enp-partner-applications",
			summary: "Submit ENP partner application",
			description: "Submit a QLegal ENP Partner Network application from the public form",
			tags: ["ENP Partner Applications"],
			spec: spec => ({ ...spec, security: [] }),
		})
		.input(CreateEnpPartnerApplicationSchema)
		.output(EnpPartnerApplicationSchema),
}
