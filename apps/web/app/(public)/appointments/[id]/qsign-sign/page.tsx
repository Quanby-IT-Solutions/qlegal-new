import { Suspense } from "react"
import type { Metadata } from "next"

import { Spinner } from "@/core/components/ui/spinner"
import { QsignMeetingSignPage } from "@/features/qsign-signing/components/qsign-meeting-sign-page"

export const metadata: Metadata = {
	title: "Sign document",
}

export default async function AppointmentQsignSignPage({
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
			<QsignMeetingSignPage meetingId={id} />
		</Suspense>
	)
}
