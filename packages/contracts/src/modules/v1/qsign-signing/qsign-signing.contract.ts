import { oc } from "@orpc/contract"
import { z } from "zod"

import {
	ReplaceSigningFieldsResultSchema,
	ReplaceSigningFieldsSchema,
	SigningDocumentSchema,
	SigningFieldSchema,
	SigningScopeSchema,
} from "./qsign-signing.schema.js"

export const qsignSigningContract = {
	getSigningDocument: oc
		.route({
			method: "POST",
			path: "/qsign-signing/document",
			summary: "Short-lived URL for the original PDF of a qsign signing document",
			tags: ["Qsign signing"],
		})
		.input(SigningScopeSchema)
		.output(SigningDocumentSchema),

	listSigningFields: oc
		.route({
			method: "POST",
			path: "/qsign-signing/fields/list",
			summary: "List placed fields for a qsign QuickSign project or meeting document",
			tags: ["Qsign signing"],
		})
		.input(SigningScopeSchema)
		.output(z.array(SigningFieldSchema)),

	replaceSigningFields: oc
		.route({
			method: "PUT",
			path: "/qsign-signing/fields",
			summary: "Replace the whole field set for a qsign signing document",
			tags: ["Qsign signing"],
		})
		.input(ReplaceSigningFieldsSchema)
		.output(ReplaceSigningFieldsResultSchema),
}
