import { oc } from "@orpc/contract"

import {
	CreateCancellationFeePaymentInputSchema,
	CreateCancellationFeePaymentResultSchema,
	WalletApplyToQuoteInputSchema,
	WalletApplyToQuoteResultSchema,
	WalletListLedgerInputSchema,
	WalletListLedgerResultSchema,
	WalletRemoveFromQuoteInputSchema,
	WalletRemoveFromQuoteResultSchema,
	WalletRequestRefundInputSchema,
	WalletRequestRefundResultSchema,
	WalletSchema,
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
}
