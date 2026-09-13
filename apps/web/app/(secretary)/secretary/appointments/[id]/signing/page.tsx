import type { Metadata } from "next"

import { SecretaryAppointmentSigningContent } from "@/features/secretary/components/secretary-appointment-signing-content"

export const metadata: Metadata = {
	title: "Session signing",
}

export default async function SecretaryAppointmentSigningPage({
	params,
}: {
	params: Promise<{ id: string }>
}) {
	const { id } = await params
	return <SecretaryAppointmentSigningContent appointmentId={id} />
}
