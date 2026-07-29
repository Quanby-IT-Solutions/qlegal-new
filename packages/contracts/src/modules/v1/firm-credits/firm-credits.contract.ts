import { oc } from "@orpc/contract"

import {
	FirmCreditTopUpPaymentStatusSchema,
	FirmCreditTopUpRequestSchema,
	FirmCreditsListLedgerResultSchema,
	FirmCreditsListMyLedgerInputSchema,
	FirmCreditsListMyTopUpRequestsInputSchema,
	FirmCreditsListTopUpRequestsResultSchema,
	FirmCreditsMineSchema,
	FirmCreditsRequestTopUpResultSchema,
	FirmCreditsRequestTopUpSchema,
	FirmCreditsStartTopUpCheckoutInputSchema,
	FirmCreditsStartTopUpCheckoutResultSchema,
	FirmCreditsSubmitTopUpPaymentSchema,
	FirmCreditsTopUpPaymentBrandsSchema,
	FirmCreditsTopUpRequestIdSchema,
} from "./firm-credits.schema.js"

/**
 * Firm-facing enterprise credit APIs (Gorriceta sub-org admins + platform admins).
 * Quote / confirm / reject stay on admin.firmCredits* routes.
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
			summary: "Request a firm credit top-up; Quanby superadmin sets the price next",
			tags: ["FirmCredits"],
		})
		.input(FirmCreditsRequestTopUpSchema)
		.output(FirmCreditsRequestTopUpResultSchema),

	listMyTopUpRequests: oc
		.route({
			method: "GET",
			path: "/firm-credits/me/top-up-requests",
			summary: "List top-up requests for the caller's firm billing org",
			tags: ["FirmCredits"],
		})
		.input(FirmCreditsListMyTopUpRequestsInputSchema)
		.output(FirmCreditsListTopUpRequestsResultSchema),

	getTopUpPaymentStatus: oc
		.route({
			method: "GET",
			path: "/firm-credits/me/top-up-requests/{requestId}/payment",
			summary: "Get AltPayNet payment status for a firm credit top-up",
			tags: ["FirmCredits"],
		})
		.input(FirmCreditsTopUpRequestIdSchema)
		.output(FirmCreditTopUpPaymentStatusSchema),

	listTopUpPaymentBrands: oc
		.route({
			method: "GET",
			path: "/firm-credits/me/top-up-requests/{requestId}/payment-brands",
			summary: "List AltPayNet payment brands for a firm credit top-up",
			tags: ["FirmCredits"],
		})
		.input(FirmCreditsTopUpRequestIdSchema)
		.output(FirmCreditsTopUpPaymentBrandsSchema),

	startTopUpCheckout: oc
		.route({
			method: "POST",
			path: "/firm-credits/me/top-up-requests/{requestId}/checkout",
			summary: "Start online payment for a quoted firm credit top-up",
			tags: ["FirmCredits"],
		})
		.input(FirmCreditsStartTopUpCheckoutInputSchema)
		.output(FirmCreditsStartTopUpCheckoutResultSchema),

	submitTopUpPayment: oc
		.route({
			method: "POST",
			path: "/firm-credits/me/top-up-requests/{requestId}/submit-payment",
			summary: "Submit offline payment reference for a quoted firm credit top-up",
			tags: ["FirmCredits"],
		})
		.input(FirmCreditsSubmitTopUpPaymentSchema)
		.output(FirmCreditTopUpRequestSchema),

	cancelTopUpRequest: oc
		.route({
			method: "POST",
			path: "/firm-credits/me/top-up-requests/{requestId}/cancel",
			summary: "Cancel an open firm credit top-up request",
			tags: ["FirmCredits"],
		})
		.input(FirmCreditsTopUpRequestIdSchema)
		.output(FirmCreditTopUpRequestSchema),
}
