"use client"

import type { Appointment, DocumentReviewRequest } from "@repo/contracts"

import {
	useDocumentReviewRequestQuery,
	useDocumentReviewRequestsQuery,
} from "@/features/document-review/api/document-review.hooks"
import { ReviewDocumentVersionsCard } from "@/features/document-review/components/review-document-versions-card"

export function reviewMatchesAppointment(request: DocumentReviewRequest, appointmentId: string): boolean {
	return (
		request.approvedAppointmentId === appointmentId ||
		request.quoteAppointmentId === appointmentId ||
		(request.childAppointmentIds ?? []).includes(appointmentId)
	)
}

/**
 * After a quote is sent, and until REN starts, the client and ENP still share
 * document versions on the appointment. Starting the session closes this room.
 */
export function AppointmentDocumentsCard({
	appointment,
	viewer,
	layout = "default",
	hideUploadButton = false,
	hidePreviewCard = false,
}: {
	appointment: Pick<Appointment, "id" | "status" | "documentsCount">
	viewer: "client" | "assigned-enp" | "other"
	/** `mobile`: the ENP phone layout, with a full-screen "Preview document" card below. */
	layout?: "default" | "mobile"
	/** Desktop ENP appointment page: hide the header Upload control, keep Replace. */
	hideUploadButton?: boolean
	/** Desktop ENP appointment page: hide the "Preview document" card, keep View. */
	hidePreviewCard?: boolean
}) {
	const versionsOpen = appointment.status === "quote_sent" || appointment.status === "confirmed"
	const listQ = useDocumentReviewRequestsQuery()
	const linkedId = versionsOpen
		? listQ.data?.find(request => reviewMatchesAppointment(request, appointment.id))?.id
		: undefined
	const requestQ = useDocumentReviewRequestQuery(linkedId)
	const request = versionsOpen ? requestQ.data : undefined

	if (!request) return null

	const uploadClosedReason = request.notarizationComplete
		? "The session has finished"
		: request.files.some(file => file.signingLocked)
			? "The document was already sent for signing"
			: null
	return (
		<ReviewDocumentVersionsCard
			request={request}
			viewer={viewer}
			uploadClosedReason={uploadClosedReason}
			layout={layout}
			hideUploadButton={hideUploadButton}
			hidePreviewCard={hidePreviewCard}
		/>
	)
}
