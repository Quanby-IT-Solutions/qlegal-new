import { showsGenericOtherCancellationNote, type Appointment } from "@repo/contracts"

import { Card, CardContent, CardHeader, CardTitle } from "@/core/components/ui/card"

export function AppointmentCancellationDetails({
	appointment,
}: {
	appointment: Pick<
		Appointment,
		"status" | "declineReason" | "cancelledBy" | "cancelReasonCode" | "updatedAt"
	>
}) {
	if (appointment.status !== "cancelled") return null
	const reason = appointment.declineReason?.trim()
	if (!reason) return null

	// The contract types `updatedAt` as a Date, but the OpenAPI client hands back the JSON
	// ISO string. Calling `.toISOString()` on it crashed the page into the global error
	// boundary right after a cancellation, so always normalise before formatting.
	const cancelledAt = toValidDate(appointment.updatedAt)

	const actor =
		appointment.cancelledBy === "client"
			? "Client"
			: appointment.cancelledBy === "enp"
				? "ENP"
				: null

	return (
		<Card aria-label="Cancellation details">
			<CardHeader>
				<CardTitle className="text-base">Cancellation details</CardTitle>
			</CardHeader>
			<CardContent className="space-y-2 text-sm">
				<div>
					<span className="font-medium">Reason: </span>
					<span className="break-words whitespace-pre-wrap">{reason}</span>
				</div>
				{showsGenericOtherCancellationNote(appointment.cancelReasonCode, reason) ? (
					<p className="text-muted-foreground text-xs">Other — explanation provided above.</p>
				) : null}
				{actor ? (
					<div>
						<span className="font-medium">Cancelled by: </span>
						{actor}
					</div>
				) : null}
				{cancelledAt ? (
					<div>
						<span className="font-medium">Cancelled at: </span>
						<time dateTime={cancelledAt.toISOString()}>
							{cancelledAt.toLocaleString("en-PH", {
								timeZone: "Asia/Manila",
							})}
						</time>
					</div>
				) : null}
			</CardContent>
		</Card>
	)
}

function toValidDate(value: Date | string | null | undefined): Date | null {
	if (!value) return null
	const date = value instanceof Date ? value : new Date(value)
	return Number.isNaN(date.getTime()) ? null : date
}
