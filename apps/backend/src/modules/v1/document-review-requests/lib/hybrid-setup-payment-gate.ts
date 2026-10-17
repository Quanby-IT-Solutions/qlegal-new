import { ORPCError } from "@orpc/server"
import { and, eq } from "drizzle-orm"

import { documentReviewRequests } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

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
