import { Suspense } from "react"
import type { Metadata } from "next"

import { Spinner } from "@/core/components/ui/spinner"
import { QsignMeetingPlotPage } from "@/features/qsign-signing/components/qsign-meeting-plot-page"

export const metadata: Metadata = {
	title: "Place signature fields",
}

export default async function AppointmentQsignPlotPage({
	params,
}: {
	params: Promise<{ id: string }>
}) {
	const { id } = await params

	return (
		<Suspense
			fallback={
				<div className="text-muted-foreground flex items-center justify-center gap-2 py-16 text-sm">
					<Spinner />
					Loading…
				</div>
			}
		>
			<QsignMeetingPlotPage meetingId={id} />
		</Suspense>
	)
}
