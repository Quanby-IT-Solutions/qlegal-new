import type { Metadata } from "next"
import { Suspense } from "react"

import { PageHeader } from "@/core/components/page-header"
import { AppointmentsUploadsRedirect } from "@/features/appointments/components/appointments-uploads-redirect"
import { NotarizationHubContent } from "@/features/appointments/components/notarization-hub-content"

export const metadata: Metadata = {
	title: "Appointments",
}

export default function AppointmentsPage() {
	return (
		<div className="w-full space-y-4">
			<PageHeader
				title="Appointments"
				description="Track notarization sessions, manage scheduled appointments, and review document upload requests."
			/>
			<Suspense fallback={<p className="text-muted-foreground text-sm">Loading…</p>}>
				<AppointmentsUploadsRedirect />
				<NotarizationHubContent />
			</Suspense>
		</div>
	)
}
