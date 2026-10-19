import { oc } from "@orpc/contract"

import {
	EnpWalletListLedgerInputSchema,
	EnpWalletListLedgerResultSchema,
	EnpWalletSchema,
	WalletListLedgerInputSchema,
	WalletListLedgerResultSchema,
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

	requestRefund: oc
		.route({
			method: "POST",
			path: "/wallet/request-refund",
			summary: "Request a refund of QLegal Wallet balance to the original payment method",
			tags: ["Wallet"],
		})
		.input(WalletRequestRefundInputSchema)
		.output(WalletRequestRefundResultSchema),
}
