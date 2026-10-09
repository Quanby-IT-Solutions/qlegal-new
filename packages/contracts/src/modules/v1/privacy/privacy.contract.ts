import { oc } from "@orpc/contract"
import { z } from "zod"

import {
	ConsentRecordSchema,
	DataSubjectReceiptSchema,
	DataSubjectRequestInputSchema,
	WithdrawConsentInputSchema,
} from "./privacy.schema.js"

export const privacyContract = {
	listConsents: oc
		.route({
			method: "GET",
			path: "/privacy/consents",
			summary: "List this user's per-purpose consent records",
			tags: ["Privacy"],
		})
		.output(z.array(ConsentRecordSchema)),

	withdrawConsent: oc
		.route({
			method: "POST",
			path: "/privacy/consents/withdraw",
			summary: "Withdraw one consent, where lawful",
			tags: ["Privacy"],
		})
		.input(WithdrawConsentInputSchema)
		.output(DataSubjectReceiptSchema),

	requestCopy: oc
		.route({
			method: "POST",
			path: "/privacy/requests/copy",
			summary: "Request a copy of the personal data held (portability)",
			tags: ["Privacy"],
		})
		.input(DataSubjectRequestInputSchema)
		.output(DataSubjectReceiptSchema),

	requestDeletion: oc
		.route({
			method: "POST",
			path: "/privacy/requests/deletion",
			summary: "Request erasure of the account",
			tags: ["Privacy"],
		})
		.input(DataSubjectRequestInputSchema)
		.output(DataSubjectReceiptSchema),
}
