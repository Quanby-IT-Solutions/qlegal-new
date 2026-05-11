"use client"

import dynamic from "next/dynamic"

const AppointmentMeetingContent = dynamic(
	() =>
		import("./appointment-meeting-content").then(mod => ({
			default: mod.AppointmentMeetingContent,
		})),
	{
		ssr: false,
		loading: () => <p className="text-muted-foreground text-sm">Loading meeting…</p>,
	}
)

export function AppointmentMeetingRouteEntry({ appointmentId }: { appointmentId: string }) {
	return <AppointmentMeetingContent appointmentId={appointmentId} />
}
