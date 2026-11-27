import { oc } from "@orpc/contract"

import { DataSubjectReceiptSchema, DataSubjectRequestInputSchema } from "./privacy.schema.js"

export const privacyContract = {
	requestDeletion: oc
		.route({
			method: "POST",
			path: "/privacy/requests/deletion",
			summary: "Request erasure of the signed-in user's account",
			tags: ["Privacy"],
		})
		.input(DataSubjectRequestInputSchema)
		.output(DataSubjectReceiptSchema),
}
