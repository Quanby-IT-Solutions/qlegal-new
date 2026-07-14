import { AppointmentLobbySkeleton } from "@/features/appointments/components/appointment-lobby-content"

export default function AppointmentLobbyLoading() {
	return (
		<div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
			<AppointmentLobbySkeleton />
		</div>
	)
}
