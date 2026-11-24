import { oc } from "@orpc/contract"

import {
	EnpWalletListLedgerInputSchema,
	EnpWalletListLedgerResultSchema,
	EnpWalletSchema,
} from "./wallet.schema.js"

export const walletContract = {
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
}
