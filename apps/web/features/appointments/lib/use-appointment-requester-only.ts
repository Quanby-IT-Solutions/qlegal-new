"use client"

import type { Appointment } from "@repo/contracts"

import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"
import { useDocumentReviewRequestsQuery } from "@/features/document-review/api/document-review.hooks"
import {
	type UploaderRequesterOnlyScope,
} from "@/features/document-review/lib/uploader-requester-only"

import { appointmentUploaderRequesterOnlyScope } from "./appointment-requester-only"

export type AppointmentRequesterOnly = {
	scope: UploaderRequesterOnlyScope
	/** The viewer is the booking client and ticked "I'm not a signer" on every document. */
	bookingClientRequesterOnly: boolean
	/** The viewer is the booking client and ticked it on some documents only (still joins). */
	bookingClientMixedRequesterOnly: boolean
}

/**
 * Reads the linked upload's per-document "I'm not a signer" flags for an appointment-based
 * surface. Uses the shared review-requests list query, so several cards share one request.
 */
export function useAppointmentRequesterOnly(
	appointment:
		| (Pick<Appointment, "id" | "clientId"> & { parentAppointmentId?: string | null })
		| null
		| undefined
	): AppointmentRequesterOnly {
	const reviewsQ = useDocumentReviewRequestsQuery()
	const profileQ = useAuthProfileMeQuery()
	const viewerId = profileQ.data?.id
	const scope = appointmentUploaderRequesterOnlyScope(reviewsQ.data, appointment)
	const isBookingClient = Boolean(viewerId && appointment && appointment.clientId === viewerId)
	return {
		scope,
		bookingClientRequesterOnly: isBookingClient && scope === "all",
		bookingClientMixedRequesterOnly: isBookingClient && scope === "some",
	}
}

