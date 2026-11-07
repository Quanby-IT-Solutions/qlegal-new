import type { Metadata } from "next"

import { BillingAccountDetailContent } from "@/features/client-billing/components/billing-account-detail-content"
import { canAccessFirmAdminPages } from "@/features/admin/lib/firm-admin-access"
import { denyUnlessBootstrapRole } from "@/features/auth/lib/deny-unless-bootstrap-role"
import { loadSessionBootstrap } from "@/features/dashboard/server/load-session-bootstrap"

export const metadata: Metadata = { title: "Billing arrangement" }

export default async function AdminBillingAccountPage({
	params,
}: {
	params: Promise<{ accountId: string }>
}) {
	const profile = await loadSessionBootstrap()
	const denied = denyUnlessBootstrapRole(profile, canAccessFirmAdminPages)
	if (denied) return denied

	const { accountId } = await params
	return (
		<div className="mx-auto w-full max-w-4xl">
			<BillingAccountDetailContent accountId={accountId} variant="firm" />
		</div>
	)
}
