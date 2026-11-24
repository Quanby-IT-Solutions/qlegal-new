import type { Metadata } from "next"
import { redirect } from "next/navigation"

import { PageHeader } from "@/core/components/page-header"
import { loadSessionBootstrap } from "@/features/dashboard/server/load-session-bootstrap"
import { StaffOfwConsultationScheduler } from "@/features/staff-consultation-booking/components/staff-ofw-consultation-scheduler"

export const metadata: Metadata = {
	title: "OFW Consultations",
}

export default async function AdminScheduleConsultationPage() {
	const profile = await loadSessionBootstrap()
	if (profile?.role !== "super_admin") {
		redirect("/admin")
	}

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
