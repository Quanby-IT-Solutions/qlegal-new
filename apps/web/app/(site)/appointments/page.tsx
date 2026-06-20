import type { Metadata } from "next"
import { Suspense } from "react"

import { PageHeader } from "@/core/components/page-header"
import { NotarizationHubContent } from "@/features/appointments/components/notarization-hub-content"

export const metadata: Metadata = {
	title: "Appointments",
}

export default function AppointmentsPage() {
	return (
		<div className="w-full space-y-4">
			<PageHeader
				title="Appointments"
				description="Track document uploads and notarization sessions in one place."
			/>
			<Suspense fallback={<p className="text-muted-foreground text-sm">Loading…</p>}>
				<NotarizationHubContent />
			</Suspense>
		</div>
	)
}
