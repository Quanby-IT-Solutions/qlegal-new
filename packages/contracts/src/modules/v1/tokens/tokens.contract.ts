import { oc } from "@orpc/contract"

import {
	CreateTokenPurchaseInputSchema,
	CreateTokenPurchaseResultSchema,
	GetTokenPurchaseStatusInputSchema,
	TokenBalanceSchema,
	TokenListLedgerInputSchema,
	TokenListLedgerResultSchema,
	TokenPaymentBrandsSchema,
	TokenPurchaseStatusSchema,
} from "./tokens.schema.js"

export const tokensContract = {
	get: oc
		.route({
			method: "GET",
			path: "/tokens",
			summary: "Get client token balance and recent ledger",
			tags: ["Tokens"],
		})
		.output(TokenBalanceSchema),

	listLedger: oc
		.route({
			method: "GET",
			path: "/tokens/ledger",
			summary: "List client token ledger entries",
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
			summary: "Create AltPayNet checkout to buy tokens (₱1 = 1 token)",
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
}
