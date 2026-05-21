import type { Metadata } from "next"

import { AppointmentLobbyContent } from "@/features/appointments/components/appointment-lobby-content"

export const metadata: Metadata = {
	title: "Session lobby",
}

export default async function AppointmentLobbyPage({
	params,
}: {
	params: Promise<{ id: string }>
}) {
	const { id } = await params

	return <AppointmentLobbyContent appointmentId={id} />
}
