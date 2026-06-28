"use client"

import type { Appointment } from "@repo/contracts"

import { appointmentRefundStatusNotice } from "@/features/appointments/lib/appointment-refund-status"

export function AppointmentRefundStatusNotice({
	status,
}: {
	status: Appointment["refundRequestStatus"]
}) {
	const notice = appointmentRefundStatusNotice(status)
	if (!notice) return null

	const isPending = status === "pending_approval"
	const isProcessing = status === "processing" || status === "approved"
	const isSuccess = status === "completed"
	const isError = status === "failed" || status === "rejected"

	return (
		<div
			className={
				isPending || isProcessing
					? "rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2.5 text-xs leading-snug"
					: isSuccess
						? "rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2.5 text-xs leading-snug"
						: isError
							? "rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2.5 text-xs leading-snug"
							: "bg-muted/50 rounded-lg border px-3 py-2.5 text-xs leading-snug"
			}
			role="status"
		>
			<p className="font-medium">{notice.title}</p>
			<p className="text-muted-foreground mt-1">{notice.description}</p>
		</div>
	)
}
