import { and, eq } from "drizzle-orm"
import { ORPCError } from "@orpc/server"

import { tlpeSavedCards } from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import type { TlpeService } from "@/services/tlpe/tlpe.service"
import type { TlpeCustomerInput } from "@/services/tlpe/tlpe-customer-mapper"

export const SAVED_CARD_FEE_BRAND_LABEL = "Card"

export interface ActiveSavedCard {
	id: string
	tlpeReference: string
	maskedPan: string | null
	brandLabel: string | null
}

/**
 * Load an active saved card owned by `userId`, or throw ORPC errors.
 */
export async function requireActiveSavedCard(
	userId: string,
	savedCardId: string
): Promise<ActiveSavedCard> {
	const [card] = await db
		.select({
			id: tlpeSavedCards.id,
			userId: tlpeSavedCards.userId,
			tlpeReference: tlpeSavedCards.tlpeReference,
			maskedPan: tlpeSavedCards.maskedPan,
			brandLabel: tlpeSavedCards.brandLabel,
			status: tlpeSavedCards.status,
		})
		.from(tlpeSavedCards)
		.where(and(eq(tlpeSavedCards.id, savedCardId), eq(tlpeSavedCards.userId, userId)))
		.limit(1)

	if (!card) {
		throw new ORPCError("NOT_FOUND", { message: "Saved card not found" })
	}
	if (card.status !== "active") {
		throw new ORPCError("BAD_REQUEST", {
			message: "Saved card is not active. Finish registration or choose another card.",
		})
	}
	const ref = card.tlpeReference?.trim()
	if (!ref) {
		throw new ORPCError("BAD_REQUEST", {
			message: "Saved card is missing its AltPayNet registration reference",
		})
	}

	return {
		id: card.id,
		tlpeReference: ref,
		maskedPan: card.maskedPan,
		brandLabel: card.brandLabel,
	}
}

export interface ScheduleSavedCardChargeResult {
	scheduleReference: string
	card: ActiveSavedCard
	metadata: {
		paymentMethod: "tlpe_saved_card"
		savedCardId: string
		tlpeCardReference: string
		tlpeScheduleReference: string
		paymentBrandLabel: string
		maskedPan: string | null
	}
}

/**
 * POST /schedule with the card registration reference for a one-off near-term charge.
 */
export async function scheduleSavedCardCharge(opts: {
	tlpe: TlpeService
	userId: string
	savedCardId: string
	intentId: string
	amountPhp: number
	description: string
	customer: TlpeCustomerInput
	callbackUrl?: string
}): Promise<ScheduleSavedCardChargeResult> {
	const card = await requireActiveSavedCard(opts.userId, opts.savedCardId)
	const scheduled = await opts.tlpe.createSchedulePayment({
		cardReference: card.tlpeReference,
		amountPhp: opts.amountPhp,
		transactionId: opts.intentId,
		description: opts.description,
		customer: opts.customer,
		callbackUrl: opts.callbackUrl,
	})

	const paymentBrandLabel = card.brandLabel?.trim() || SAVED_CARD_FEE_BRAND_LABEL

	return {
		scheduleReference: scheduled.scheduleReference,
		card,
		metadata: {
			paymentMethod: "tlpe_saved_card",
			savedCardId: card.id,
			tlpeCardReference: card.tlpeReference,
			tlpeScheduleReference: scheduled.scheduleReference,
			paymentBrandLabel,
			maskedPan: card.maskedPan,
		},
	}
}

/** Best-effort cancel after successful debit so the CRON does not fire again. */
export async function cancelScheduleIfPresent(
	tlpe: TlpeService,
	scheduleReference: string | null | undefined,
	log?: { warn: (msg: string) => void }
): Promise<void> {
	const ref = typeof scheduleReference === "string" ? scheduleReference.trim() : ""
	if (!ref) return
	try {
		await tlpe.cancelSchedulePayment(ref)
	} catch (e) {
		const msg = e instanceof Error ? e.message : String(e)
		log?.warn(`Failed to cancel TLPE schedule ${ref}: ${msg}`)
	}
}
