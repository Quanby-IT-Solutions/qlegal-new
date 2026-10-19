import { ORPCError } from "@orpc/server"
import { and, eq, gte, notInArray, or } from "drizzle-orm"

import { documentReviewRequests, paymentIntents } from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import { env } from "@/config/env.config"

import { hybridSetupAwaitingConfirmation } from "./hybrid-participants"

export const HYBRID_SETUP_UNCONFIRMED_PAYMENT_MESSAGE =
	"Confirm your signing setup before paying the quote."

/**
 * True when this appointment is the payment shell of a sent hybrid review quote whose
 * client has not confirmed the signing setup yet. Payment entry points must refuse it.
 */
export async function quoteAppointmentAwaitingHybridConfirmation(
	appointmentId: string
): Promise<boolean> {
	const [review] = await db
		.select({
			sessionMode: documentReviewRequests.sessionMode,
			hybridParticipants: documentReviewRequests.hybridParticipants,
			hybridSetupConfirmedAt: documentReviewRequests.hybridSetupConfirmedAt,
			hybridSetupLockedAt: documentReviewRequests.hybridSetupLockedAt,
		})
		.from(documentReviewRequests)
		.where(
			and(
				eq(documentReviewRequests.quoteAppointmentId, appointmentId),
				eq(documentReviewRequests.status, "quote_sent")
			)
		)
		.limit(1)
	return review ? hybridSetupAwaitingConfirmation(review) : false
}

export async function assertQuoteAppointmentHybridSetupConfirmed(
	appointmentId: string
): Promise<void> {
	if (await quoteAppointmentAwaitingHybridConfirmation(appointmentId)) {
		throw new ORPCError("BAD_REQUEST", { message: HYBRID_SETUP_UNCONFIRMED_PAYMENT_MESSAGE })
	}
}

export const HYBRID_SETUP_PAYMENT_IN_FLIGHT_MESSAGE =
	"A payment for this quote is in progress, so the signing setup can't be changed right now."

/**
 * True while the client is part-way through paying this quote shell: a card / TLPE checkout is
 * open or a direct-payment proof awaits the ENP. Withdrawing the payment link cannot stop those
 * (card / TLPE checkouts are not superseded, and a submitted proof means money already moved),
 * so the signing setup must not change under them. A sent e-invoice alone does not count:
 * voiding it on a setup change is the designed flow. Checkouts are never reaped, so one older
 * than the pending-intent max age is treated as abandoned.
 */
export async function quoteAppointmentPaymentInFlight(appointmentId: string): Promise<boolean> {
	const maxAgeMinutes = env.PAYMENT_INTENT_PENDING_MAX_AGE_MINUTES ?? 24 * 60
	const checkoutCutoff = new Date(Date.now() - maxAgeMinutes * 60_000)
	const [row] = await db
		.select({ id: paymentIntents.id })
		.from(paymentIntents)
		.where(
			and(
				eq(paymentIntents.appointmentId, appointmentId),
				eq(paymentIntents.purpose, "meeting_session"),
				eq(paymentIntents.status, "processing"),
				or(
					eq(paymentIntents.provider, "external"),
					and(
						notInArray(paymentIntents.provider, ["esnapped", "external"]),
						gte(paymentIntents.createdAt, checkoutCutoff)
					)
				)
			)
		)
		.limit(1)
	return Boolean(row)
}

export const HYBRID_QUOTE_PAYMENT_IN_FLIGHT_MESSAGE =
	"A payment for this quote is in progress, so the quote can't be re-sent right now."

export async function assertQuoteAppointmentPaymentNotInFlight(
	appointmentId: string | null,
	message: string = HYBRID_SETUP_PAYMENT_IN_FLIGHT_MESSAGE
): Promise<void> {
	if (appointmentId && (await quoteAppointmentPaymentInFlight(appointmentId))) {
		throw new ORPCError("BAD_REQUEST", { message })
	}
}
