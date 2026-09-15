import { oc } from "@orpc/contract"

import {
	CreateTokenPurchaseInputSchema,
	CreateTokenPurchaseResultSchema,
	GetDocumentReviewTokenEstimateInputSchema,
	GetSessionTokenChargePreviewInputSchema,
	GetTokenPurchaseStatusInputSchema,
	SessionTokenChargePreviewSchema,
	TokenApplyToQuoteInputSchema,
	TokenApplyToQuoteResultSchema,
	TokenBalanceSchema,
	TokenListLedgerInputSchema,
	TokenListLedgerResultSchema,
	TokenPaymentBrandsSchema,
	TokenPurchaseStatusSchema,
	TokenRemoveFromQuoteInputSchema,
	TokenRemoveFromQuoteResultSchema,
} from "./tokens.schema.js"

export const tokensContract = {
	get: oc
		.route({
			method: "GET",
			path: "/tokens",
			summary: "Get token balance and recent ledger (client or ENP)",
			tags: ["Tokens"],
		})
		.output(TokenBalanceSchema),

	listLedger: oc
		.route({
			method: "GET",
			path: "/tokens/ledger",
			summary: "List token ledger entries",
			tags: ["Tokens"],
		})
		.input(TokenListLedgerInputSchema)
		.output(TokenListLedgerResultSchema),

	applyToQuote: oc
		.route({
			method: "POST",
			path: "/tokens/apply-to-quote",
			summary: "Apply cancelled-booking token credit toward a booking quote",
			tags: ["Tokens"],
		})
		.input(TokenApplyToQuoteInputSchema)
		.output(TokenApplyToQuoteResultSchema),

	removeFromQuote: oc
		.route({
			method: "POST",
			path: "/tokens/remove-from-quote",
			summary: "Remove cancelled-booking token credit from a booking quote",
			tags: ["Tokens"],
		})
		.input(TokenRemoveFromQuoteInputSchema)
		.output(TokenRemoveFromQuoteResultSchema),

	listPaymentBrands: oc
		.route({
			method: "GET",
			path: "/tokens/payment-brands",
			summary: "List AltPayNet TLPE brands for token purchase",
			tags: ["Tokens"],
		})
		.output(TokenPaymentBrandsSchema),

	purchase: oc
		.route({
			method: "POST",
			path: "/tokens/purchase",
			summary: "Create AltPayNet checkout to buy tokens (₱50 = 1 token)",
			tags: ["Tokens"],
		})
		.input(CreateTokenPurchaseInputSchema)
		.output(CreateTokenPurchaseResultSchema),

	getPurchaseStatus: oc
		.route({
			method: "GET",
			path: "/tokens/purchase/{paymentIntentId}",
			summary: "Get token purchase payment status (optional TLPE sync)",
			tags: ["Tokens"],
		})
		.input(GetTokenPurchaseStatusInputSchema)
		.output(TokenPurchaseStatusSchema),

	getSessionChargePreview: oc
		.route({
			method: "GET",
			path: "/tokens/session-charge/{appointmentId}",
			summary: "Preview ENP session token charge (liveness + documents)",
			tags: ["Tokens"],
		})
		.input(GetSessionTokenChargePreviewInputSchema)
		.output(SessionTokenChargePreviewSchema),

	getDocumentReviewTokenEstimate: oc
		.route({
			method: "GET",
			path: "/tokens/review-request-estimate/{reviewRequestId}",
			summary: "Preview ENP session Qredits from a document review request before appointment",
			tags: ["Tokens"],
		})
		.input(GetDocumentReviewTokenEstimateInputSchema)
		.output(SessionTokenChargePreviewSchema),
}
