import { oc } from "@orpc/contract"
import { z } from "zod"

import { EnbAccessRequestSchema } from "../registry/enb-compliance.schema.js"
import { RequestCertifiedTrueCopySchema, SignedDocumentSchema } from "./signed.schema.js"

export const signedContract = {
	listDocuments: oc
		.route({
			method: "GET",
			path: "/signed/documents",
			summary: "List completed signed documents for the current client",
			tags: ["Signed"],
		})
		.output(z.array(SignedDocumentSchema)),

	requestCertifiedTrueCopy: oc
		.route({
			method: "POST",
			path: "/signed/documents/certified-true-copy",
			summary: "Request a certified true copy of a notarized document from the ENP",
			tags: ["Signed"],
		})
		.input(RequestCertifiedTrueCopySchema)
		.output(EnbAccessRequestSchema),
}
