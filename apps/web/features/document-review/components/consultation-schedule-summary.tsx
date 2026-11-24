import { cn } from "@/core/lib/utils"

import type { DocumentReviewRequest } from "../api/document-review.hooks"
import {
	formatConsultationSchedule,
	resolveConsultationScheduleDisplay,
} from "../lib/consultation-schedule"

export function ConsultationScheduleSummary({
	request,
	viewer,
	className,
}: {
	request: Pick<
		DocumentReviewRequest,
		"appointmentPurpose" | "status" | "proposedSlots" | "quoteScheduledAt" | "quoteDurationMinutes"
	>
	viewer: "client" | "enp"
	className?: string
}) {
	const display = resolveConsultationScheduleDisplay(request)
	if (!display) return null

	return (
		<div
			className={cn(
				"border-primary/25 bg-primary/5 rounded-lg border px-3 py-2 text-xs",
				className
			)}
		>
			<p className="text-muted-foreground font-medium">
				{display.kind === "quoted"
					? "Meeting time"
					: viewer === "enp"
						? "Client's requested time"
						: "Requested time"}
			</p>
			<p className="text-foreground mt-0.5 text-sm font-semibold">
				{formatConsultationSchedule(display.headlineIso, request.quoteDurationMinutes)}
			</p>
			{display.changedFromIso ? (
				<p className="text-muted-foreground mt-1">
					{viewer === "client"
						? "The lawyer proposed a different time. You requested "
						: "Client originally requested "}
					{formatConsultationSchedule(display.changedFromIso)}.
				</p>
			) : null}
		</div>
	)
}
