import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { AdminEnpPartnerApplicationDetailContent } from "@/features/admin/components/admin-enp-partner-application-detail-content"
import { denyUnlessBootstrapRole } from "@/features/auth/lib/deny-unless-bootstrap-role"
import { isSalesOperator } from "@/features/auth/lib/operator-portal-roles"
import { loadSessionBootstrap } from "@/features/dashboard/server/load-session-bootstrap"

export const metadata: Metadata = {
	title: "ENP Partner Application",
}

export default async function AdminEnpPartnerApplicationDetailPage({
	params,
}: {
	params: Promise<{ id: string }>
}) {
	const profile = await loadSessionBootstrap()
	const denied = denyUnlessBootstrapRole(profile, isSalesOperator)
	if (denied) return denied

	const { id } = await params
	const applicationId = Number(id)

	if (!Number.isInteger(applicationId) || applicationId <= 0) {
		return (
			<div className="space-y-6">
				<PageHeader title="ENP Partner Application" description="Application detail" />
				<p className="text-destructive text-sm">Invalid application ID.</p>
			</div>
		)
	}

	return (
		<div className="space-y-6">
			<PageHeader
				title={`ENP Application #${applicationId}`}
				description="Review application details and update review status."
			/>
			<AdminEnpPartnerApplicationDetailContent applicationId={applicationId} />
		</div>
	)
}
