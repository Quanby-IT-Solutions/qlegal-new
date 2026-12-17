import type { Appointment, DocumentReviewRequest } from "@repo/contracts"

import {
	uploaderRequesterOnlyScope,
	type UploaderRequesterOnlyScope,
} from "@/features/document-review/lib/uploader-requester-only"

type AppointmentRef = Pick<Appointment, "id"> & { parentAppointmentId?: string | null }

/** Same link rule as `reviewMatchesAppointment` (appointment-documents-card). */
function reviewLinkedToAppointment(review: DocumentReviewRequest, appointmentId: string): boolean {
	return (
		review.approvedAppointmentId === appointmentId ||
		review.quoteAppointmentId === appointmentId ||
		(review.childAppointmentIds ?? []).includes(appointmentId)
	)
}

/**
 * "I'm not a signer" scope of the upload behind an appointment, for appointment-based surfaces
 * (appointment detail, lobby, appointments list cards, dashboard, transactions). Split REN child
 * meetings are matched through their parent. "none" when no upload is linked.
 */
export function appointmentUploaderRequesterOnlyScope(
	reviews: ReadonlyArray<DocumentReviewRequest> | null | undefined,
	appointment: AppointmentRef | null | undefined
): UploaderRequesterOnlyScope {
	if (!appointment || !reviews?.length) return "none"
	const ids = [appointment.id, appointment.parentAppointmentId].filter(
		(id): id is string => Boolean(id)
	)
	const linked = reviews.filter(review =>
		ids.some(id => reviewLinkedToAppointment(review, id))
	)
	if (linked.length === 0) return "none"
	return uploaderRequesterOnlyScope(linked.flatMap(review => review.files ?? []))
}

/**
 * True when this viewer is the booking client of the appointment and ticked "I'm not a signer"
 * on every document. They are not asked to sign; they may still join the live room to observe.
 */
export function bookingClientIsRequesterOnly(
	reviews: ReadonlyArray<DocumentReviewRequest> | null | undefined,
	appointment: (AppointmentRef & Pick<Appointment, "clientId">) | null | undefined,
	viewerUserId: string | null | undefined
): boolean {
	if (!appointment || !viewerUserId || appointment.clientId !== viewerUserId) return false
	return appointmentUploaderRequesterOnlyScope(reviews, appointment) === "all"
}

