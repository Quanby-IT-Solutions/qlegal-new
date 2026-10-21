import { oc } from "@orpc/contract"

import {
	DoconchainCreditUsageQuerySchema,
	DoconchainCreditUsageResultSchema,
} from "./doconchain-credit-usage.schema.js"

export const doconchainCreditUsageContract = {
	listForAdmin: oc
		.route({
			method: "GET",
			path: "/doconchain-credit-usage",
			summary: "DocOnChain document-credit consumption counted from projects we created",
			tags: ["DocOnChain Credit Usage"],
		})
		.input(DoconchainCreditUsageQuerySchema)
		.output(DoconchainCreditUsageResultSchema),
}

export type { DoconchainCreditUsageResult } from "./doconchain-credit-usage.schema.js"
