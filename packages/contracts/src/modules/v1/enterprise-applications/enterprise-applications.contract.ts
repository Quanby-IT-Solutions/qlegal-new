import { oc } from "@orpc/contract"
import { z } from "zod"

import {
	CreateEnterpriseApplicationSchema,
	EnterpriseApplicationSchema,
	SubmitEnterpriseApplicationResultSchema,
} from "./enterprise-applications.schema.js"

export const enterpriseApplicationContract = {
	/**
	 * Submit a complete Enterprise Trial Application (wizard).
	 * Document binaries are uploaded separately via multipart, then referenced by staging id.
	 * POST /enterprise-applications
	 */
	submit: oc
		.route({
			method: "POST",
			path: "/enterprise-applications",
			summary: "Submit enterprise trial application",
			description:
				"Submit the multi-step Enterprise Account application. Attachments must be uploaded first.",
			tags: ["Enterprise Applications"],
			spec: spec => ({ ...spec, security: [] }),
		})
		.input(CreateEnterpriseApplicationSchema)
		.output(SubmitEnterpriseApplicationResultSchema),

	/**
	 * Admin/sales: fetch a submitted enterprise application by id.
	 * GET /enterprise-applications/{id}
	 */
	getById: oc
		.route({
			method: "GET",
			path: "/enterprise-applications/{id}",
			summary: "Get enterprise application",
			description: "Fetch a submitted enterprise application (admin/sales).",
			tags: ["Enterprise Applications"],
		})
		.input(z.object({ id: z.string().min(1) }))
		.output(EnterpriseApplicationSchema),
}
