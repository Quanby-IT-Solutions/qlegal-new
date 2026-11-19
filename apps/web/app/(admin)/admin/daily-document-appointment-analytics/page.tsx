import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { AdminDailyDocumentAppointmentAnalyticsContent } from "@/features/admin/components/admin-daily-document-appointment-analytics-content"

export const metadata: Metadata = {
	title: "Daily Document & Appointment Analytics",
}

export default function AdminDailyDocumentAppointmentAnalyticsPage() {
	return (
		<div className="space-y-6">
			<PageHeader
				title="Daily Document & Appointment Analytics"
				description="Daily counts for available and new documents, notarizations, cancellations, and declined requests."
			/>
			<AdminDailyDocumentAppointmentAnalyticsContent />
		</div>
	)
}
