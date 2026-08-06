import { oc } from "@orpc/contract"

import {
	CreateTokenPurchaseInputSchema,
	CreateTokenPurchaseResultSchema,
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
			summary: "Create AltPayNet checkout to buy tokens (client ₱50 / ENP ₱30 = 1 token)",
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

	applyToQuote: oc
		.route({
			method: "POST",
			path: "/tokens/apply-to-quote",
			summary: "Apply token credit to a booking quote (client cancel credits)",
			tags: ["Tokens"],
		})
		.input(TokenApplyToQuoteInputSchema)
		.output(TokenApplyToQuoteResultSchema),

	removeFromQuote: oc
		.route({
			method: "POST",
			path: "/tokens/remove-from-quote",
			summary: "Remove token credit previously applied to a booking quote",
			tags: ["Tokens"],
		})
		.input(TokenRemoveFromQuoteInputSchema)
		.output(TokenRemoveFromQuoteResultSchema),
}
