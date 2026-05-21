import type { Metadata } from "next"

import { AppointmentMeetingRouteEntry } from "@/features/appointments/components/appointment-meeting-route-entry"

export const metadata: Metadata = {
	title: "Live session",
}

export default async function AppointmentMeetingPage({
	params,
}: {
	params: Promise<{ id: string }>
}) {
	const { id } = await params

	return <AppointmentMeetingRouteEntry appointmentId={id} />
}
