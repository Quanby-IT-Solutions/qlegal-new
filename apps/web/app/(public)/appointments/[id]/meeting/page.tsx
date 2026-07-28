import { Suspense } from "react"
import type { Metadata } from "next"

import { AppointmentMeetingRouteEntry } from "@/features/appointments/components/appointment-meeting-route-entry"
import { LANDING_BRAND } from "@/features/home/lib/landing-brand"

export const metadata: Metadata = {
	title: {
		absolute: `Live session | ${LANDING_BRAND.name}`,
	},
}

/**
 * Public route so guest invite links (`?guest=`) work before sign-in.
 * ENP/client also use this page when they have an active session.
 */
export default async function AppointmentMeetingPage({
	params,
}: {
	params: Promise<{ id: string }>
}) {
	const { id } = await params

	return (
		<div className="client-gorriceta font-inter bg-background text-foreground flex min-h-dvh flex-col">
			<Suspense fallback={<p className="text-muted-foreground px-4 py-8 text-sm">Loading…</p>}>
				<AppointmentMeetingRouteEntry appointmentId={id} />
			</Suspense>
		</div>
	)
}
