import type { Metadata } from "next"

import { AppointmentEnbSignRouteEntry } from "@/features/appointments/components/appointment-enb-sign-route-entry"

export const metadata: Metadata = {
	title: "Sign Notarial Book",
}

export default async function AppointmentEnbSignPage({
	params,
}: {
	params: Promise<{ id: string }>
}) {
	const { id } = await params

	return (
		<div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
			<AppointmentEnbSignRouteEntry appointmentId={id} />
		</div>
	)
}
