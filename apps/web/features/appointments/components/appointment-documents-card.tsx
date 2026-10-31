"use client"

import type { Appointment, DocumentReviewRequest } from "@repo/contracts"

import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/core/components/ui/card"
import {
	useDocumentReviewRequestQuery,
	useDocumentReviewRequestsQuery,
} from "@/features/document-review/api/document-review.hooks"
import { ReviewDocumentVersionsCard } from "@/features/document-review/components/review-document-versions-card"

function reviewMatchesAppointment(request: DocumentReviewRequest, appointmentId: string): boolean {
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
}: {
	appointment: Pick<Appointment, "id" | "status" | "documentsCount">
	viewer: "client" | "assigned-enp" | "other"
}) {
	const versionsOpen = appointment.status === "quote_sent" || appointment.status === "confirmed"
	const listQ = useDocumentReviewRequestsQuery()
	const linkedId = versionsOpen
		? listQ.data?.find(request => reviewMatchesAppointment(request, appointment.id))?.id
		: undefined
	const requestQ = useDocumentReviewRequestQuery(linkedId)
	const request = versionsOpen ? requestQ.data : undefined

	if (request) {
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
			/>
		)
	}

	const documentsLabel = `${appointment.documentsCount} ${
		appointment.documentsCount === 1 ? "document" : "documents"
	}`
	return (
		<Card>
			<CardHeader>
				<CardTitle>Documents</CardTitle>
				<CardDescription>{documentsLabel} attached to this appointment.</CardDescription>
			</CardHeader>
			<CardContent>
				<p className="text-muted-foreground text-sm leading-relaxed">
					{documentsLabel} currently attached for this appointment.
				</p>
			</CardContent>
		</Card>
	)
}
