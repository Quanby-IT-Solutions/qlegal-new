import type { Metadata } from "next"

import { AppointmentDetailPageContent } from "@/features/appointments/components/appointment-detail-page-content"

export const metadata: Metadata = {
	title: "Appointment details",
}

export default async function AppointmentDetailsPage({
	params,
}: {
	params: Promise<{ id: string }>
}) {
	const { id } = await params

	return (
		<div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:px-8">
			<AppointmentDetailPageContent appointmentId={id} />
		</div>
	)
}
