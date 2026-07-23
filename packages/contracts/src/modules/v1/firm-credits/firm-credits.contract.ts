import { oc } from "@orpc/contract"

import {
	FirmCreditsListLedgerResultSchema,
	FirmCreditsListMyLedgerInputSchema,
	FirmCreditsMineSchema,
	FirmCreditsRequestTopUpResultSchema,
	FirmCreditsRequestTopUpSchema,
} from "./firm-credits.schema.js"

/**
 * Firm-facing enterprise credit APIs (Gorriceta sub-org admins + platform admins).
 * Top-up / ensure stay on admin.firmCredits* routes.
 */
export const firmCreditsContract = {
	getMine: oc
		.route({
			method: "GET",
			path: "/firm-credits/me",
			summary: "Get the caller's firm platform credit wallet",
			tags: ["FirmCredits"],
		})
		.output(FirmCreditsMineSchema),

	listMyLedger: oc
		.route({
			method: "GET",
			path: "/firm-credits/me/ledger",
			summary: "List ledger entries for the caller's firm credit wallet",
			tags: ["FirmCredits"],
		})
		.input(FirmCreditsListMyLedgerInputSchema)
		.output(FirmCreditsListLedgerResultSchema),

	requestTopUp: oc
		.route({
			method: "POST",
			path: "/firm-credits/me/request-top-up",
			summary: "Request a firm credit top-up after commercial payment arrangement",
			tags: ["FirmCredits"],
		})
		.input(FirmCreditsRequestTopUpSchema)
		.output(FirmCreditsRequestTopUpResultSchema),
}
