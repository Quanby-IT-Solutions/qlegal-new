import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { StaffOfwConsultationScheduler } from "@/features/staff-consultation-booking/components/staff-ofw-consultation-scheduler"

export const metadata: Metadata = {
	title: "OFW Consultations",
}

export default function SalesScheduleConsultationPage() {
	return (
		<div className="space-y-6">
			<PageHeader
				title="OFW / International consultations"
				description="Book a confirmed 30-minute consultation for overseas clients. Client fee waived; ENP pays 50% Qredits."
			/>
			<StaffOfwConsultationScheduler />
		</div>
	)
}
