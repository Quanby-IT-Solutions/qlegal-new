import { Suspense } from "react"
import type { Metadata } from "next"

import { Spinner } from "@/core/components/ui/spinner"
import { IenSignRouteEntry } from "@/features/appointments/components/ien-sign-route-entry"
import { LANDING_BRAND } from "@/features/home/lib/landing-brand"

export const metadata: Metadata = {
	title: `Acknowledge and sign | ${LANDING_BRAND.name}`,
}

export default async function AppointmentIenSignPage({
	params,
}: {
	params: Promise<{ id: string }>
}) {
	const { id } = await params

	return (
		<div className="client-gorriceta font-inter bg-background text-foreground min-h-dvh">
			<div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
				<Suspense
					fallback={
						<div className="text-muted-foreground flex items-center justify-center gap-2 py-12 text-sm">
							<Spinner />
							Loading…
						</div>
					}
				>
					<IenSignRouteEntry appointmentId={id} />
				</Suspense>
			</div>
		</div>
	)
}
