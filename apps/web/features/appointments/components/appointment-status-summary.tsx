import type { Appointment } from "@repo/contracts"

import { CardDescription, CardTitle } from "@/core/components/ui/card"

import { getAppointmentStatusSummary } from "../lib/appointment-lifecycle"

export function AppointmentStatusSummary({
	appointment,
	verifiedIenEnpTurn,
}: {
	appointment: Appointment
	verifiedIenEnpTurn?: boolean
}) {
	const summary = getAppointmentStatusSummary(appointment, { verifiedIenEnpTurn })

	return (
		<>
			<CardTitle>{summary.title}</CardTitle>
			<CardDescription>{summary.description}</CardDescription>
			{summary.quoteNotes ? (
				<p className="text-muted-foreground text-sm leading-relaxed whitespace-pre-wrap">
					{summary.quoteNotes}
				</p>
			) : null}
		</>
	)
}
