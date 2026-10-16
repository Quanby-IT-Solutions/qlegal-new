import { redirect } from "next/navigation"

/**
 * Invited signers no longer pick IEN or REN themselves; the notary sets it. This route stays so
 * links in earlier invite emails still land on the appointment.
 */
export default async function AppointmentSignerChoicePage({
	params,
}: {
	params: Promise<{ id: string }>
}) {
	const { id } = await params
	redirect(`/appointments/${encodeURIComponent(id)}`)
}
