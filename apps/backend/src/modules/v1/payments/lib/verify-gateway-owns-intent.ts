import { Logger } from "@nestjs/common"

import { auditEvents } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

import {
	assertGatewayOwnsIntent,
	trustedBoundGatewayIdsFromIntent,
	type GatewayOwnershipIntent,
	type GatewayOwnershipRemote,
} from "./assert-gateway-owns-intent"

const log = new Logger("PaymentSettlementOwnership")

/** Flow A: verify remote txn owns intent; log + audit every rejection (PMT-1). */
export async function verifyGatewayOwnsIntentOrReject(input: {
	intent: GatewayOwnershipIntent & {
		externalId?: string | null
		metadata?: unknown
	}
	remote: GatewayOwnershipRemote
	actorUserId?: string | null
	source: string
}): Promise<boolean> {
	const result = assertGatewayOwnsIntent(input.intent, input.remote, {
		trustedBoundGatewayIds: trustedBoundGatewayIdsFromIntent(input.intent),
	})
	if (result.ok) return true

	log.warn(`[${input.source}] settlement rejected: ${result.detail}`)
	try {
		await db.insert(auditEvents).values({
			actorUserId: input.actorUserId ?? null,
			subOrgId: null,
			eventType: "payment_settlement_ownership_rejected",
			targetTable: "payment_intents",
			targetId: input.intent.id,
			payload: {
				source: input.source,
				reason: result.reason,
				detail: result.detail,
				remoteTransactionId: input.remote.transactionId ?? null,
				remoteMerchantReferenceId: input.remote.merchantReferenceId ?? null,
				remoteAmountPhp: input.remote.amountPhp ?? null,
				intentAmount: Math.floor(input.intent.amount),
				trustedBoundGatewayIds: trustedBoundGatewayIdsFromIntent(input.intent),
			},
		})
	} catch (e) {
		const msg = e instanceof Error ? e.message : String(e)
		log.warn(`Failed to audit settlement rejection for ${input.intent.id}: ${msg.slice(0, 200)}`)
	}
	return false
}
