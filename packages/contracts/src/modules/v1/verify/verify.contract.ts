import { oc } from "@orpc/contract"

import { VerifyDocumentInputSchema, VerifyDocumentResultSchema } from "./verify.schema.js"

export const verifyContract = {
	document: oc
		.route({
			method: "POST",
			path: "/verify/document",
			summary:
				"Verify a legacy notarized document by vault code against the local notarial ledger (non-QS codes only)",
			tags: ["Verify"],
			spec: spec => ({ ...spec, security: [] }),
		})
		.input(VerifyDocumentInputSchema)
		.output(VerifyDocumentResultSchema),
}
