import { oc } from "@orpc/contract"

import {
	CreateCancellationFeePaymentInputSchema,
	CreateCancellationFeePaymentResultSchema,
	CreateWalletTopUpInputSchema,
	CreateWalletTopUpResultSchema,
	EnpWalletListLedgerInputSchema,
	EnpWalletListLedgerResultSchema,
	EnpWalletSchema,
	GetWalletTopUpStatusInputSchema,
	WalletApplyToQuoteInputSchema,
	WalletApplyToQuoteResultSchema,
	WalletListLedgerInputSchema,
	WalletListLedgerResultSchema,
	WalletPaymentBrandsSchema,
	WalletRemoveFromQuoteInputSchema,
	WalletRemoveFromQuoteResultSchema,
	WalletRequestRefundInputSchema,
	WalletRequestRefundResultSchema,
	WalletSchema,
	WalletTopUpStatusSchema,
} from "./wallet.schema.js"

export const walletContract = {
	get: oc
		.route({
			method: "GET",
			path: "/wallet",
			summary: "Get QLegal Wallet balance and recent ledger",
			tags: ["Wallet"],
		})
		.output(WalletSchema),

	listLedger: oc
		.route({
			method: "GET",
			path: "/wallet/ledger",
			summary: "List QLegal Wallet ledger entries",
			tags: ["Wallet"],
		})
		.input(WalletListLedgerInputSchema)
		.output(WalletListLedgerResultSchema),

	getEnpEarnings: oc
		.route({
			method: "GET",
			path: "/wallet/enp",
			summary: "Get ENP earnings balance and recent ledger (no-show fees, etc.)",
			tags: ["Wallet"],
		})
		.output(EnpWalletSchema),

	listEnpEarningsLedger: oc
		.route({
			method: "GET",
			path: "/wallet/enp/ledger",
			summary: "List ENP earnings ledger entries",
			tags: ["Wallet"],
		})
		.input(EnpWalletListLedgerInputSchema)
		.output(EnpWalletListLedgerResultSchema),

	applyToQuote: oc
		.route({
			method: "POST",
			path: "/wallet/apply-to-quote",
			summary: "Apply QLegal Wallet balance toward a booking quote payment",
			tags: ["Wallet"],
		})
		.input(WalletApplyToQuoteInputSchema)
		.output(WalletApplyToQuoteResultSchema),

	removeFromQuote: oc
		.route({
			method: "POST",
			path: "/wallet/remove-from-quote",
			summary: "Remove previously applied QLegal Wallet balance from a booking quote",
			tags: ["Wallet"],
		})
		.input(WalletRemoveFromQuoteInputSchema)
		.output(WalletRemoveFromQuoteResultSchema),

	requestRefund: oc
		.route({
			method: "POST",
			path: "/wallet/request-refund",
			summary: "Request a refund of QLegal Wallet balance to the original payment method",
			tags: ["Wallet"],
		})
		.input(WalletRequestRefundInputSchema)
		.output(WalletRequestRefundResultSchema),

	createCancellationFeePayment: oc
		.route({
			method: "POST",
			path: "/wallet/cancellation-fee-payment",
			summary: "Create a ₱75 cancellation fee payment when wallet balance is insufficient",
			tags: ["Wallet"],
		})
		.input(CreateCancellationFeePaymentInputSchema)
		.output(CreateCancellationFeePaymentResultSchema),

	listTopUpBrands: oc
		.route({
			method: "GET",
			path: "/wallet/top-up/payment-brands",
			summary: "List AltPayNet TLPE brands for peso wallet top-up",
			tags: ["Wallet"],
		})
		.output(WalletPaymentBrandsSchema),

	createTopUp: oc
		.route({
			method: "POST",
			path: "/wallet/top-up",
			summary: "Create AltPayNet checkout to top up the peso QLegal Wallet",
			tags: ["Wallet"],
		})
		.input(CreateWalletTopUpInputSchema)
		.output(CreateWalletTopUpResultSchema),

	getTopUpStatus: oc
		.route({
			method: "GET",
			path: "/wallet/top-up/{paymentIntentId}",
			summary: "Get wallet top-up payment status (optional TLPE sync)",
			tags: ["Wallet"],
		})
		.input(GetWalletTopUpStatusInputSchema)
		.output(WalletTopUpStatusSchema),
}
