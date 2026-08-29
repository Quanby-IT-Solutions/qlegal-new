import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { AdminForbidden } from "@/features/admin/components/admin-forbidden"
import { loadSessionBootstrap } from "@/features/dashboard/server/load-session-bootstrap"
import { AdminOnboardingPartnersContent } from "@/features/onboarding-partners/components/admin-onboarding-partners-content"

export const metadata: Metadata = {
	title: "ENP Onboarding Partners",
}

export default async function AdminOnboardingPartnersPage() {
	const profile = await loadSessionBootstrap()
	if (profile?.role !== "super_admin") {
		return <AdminForbidden />
	}

	return (
		<div className="space-y-6">
			<PageHeader
				title="ENP onboarding partners"
				description="Manage partner groups, promo QR join links, and volume credit (ENP signups + partner-network applications)."
			/>
			<AdminOnboardingPartnersContent />
		</div>
	)
}
