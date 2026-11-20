import { Suspense } from "react"
import type { Metadata } from "next"

import { Spinner } from "@/core/components/ui/spinner"
import { IenSignRouteEntry } from "@/features/appointments/components/ien-sign-route-entry"

export const metadata: Metadata = {
	title: "Acknowledge and sign",
}

export default async function AppointmentIenSignPage({
	params,
	searchParams,
}: {
	params: Promise<{ id: string }>
	searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
	const { id } = await params
	// The appointment's ENP is sent on to /ien-session; say so from the first paint.
	const enpLink = (await searchParams).role === "enp"

	return (
		<div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
			<Suspense
				fallback={
					<div className="text-muted-foreground flex items-center justify-center gap-2 py-12 text-sm">
						<Spinner />
						{enpLink ? "Opening the notary session…" : "Loading…"}
					</div>
				}
			>
				<IenSignRouteEntry appointmentId={id} />
			</Suspense>
		</div>
	)
}
