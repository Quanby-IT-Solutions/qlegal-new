import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"

export const metadata: Metadata = {
	title: "Appointments",
}

export default function AppointmentsPage() {
	return (
		<div className="space-y-6">
			<PageHeader title="Appointments" description="Manage your upcoming notarization sessions." />
			<div className="text-muted-foreground rounded-lg border border-dashed p-12 text-center text-sm">
				Appointments coming soon.
			</div>
		</div>
	)
}
