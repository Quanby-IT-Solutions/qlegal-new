import type { Metadata } from "next"
import { redirect } from "next/navigation"

import { BillingAccountDetailContent } from "@/features/client-billing/components/billing-account-detail-content"
import { canManageFirmBilling } from "@/features/admin/lib/firm-admin-access"
import { denyUnlessBootstrapRole } from "@/features/auth/lib/deny-unless-bootstrap-role"
import { loadSessionBootstrap } from "@/features/dashboard/server/load-session-bootstrap"

export const metadata: Metadata = { title: "Billing arrangement" }

export default async function SecretaryBillingAccountPage({
	params,
}: {
	params: Promise<{ accountId: string }>
}) {
	const profile = await loadSessionBootstrap()
	const denied = denyUnlessBootstrapRole(profile, canManageFirmBilling)
	if (denied) return denied
	if (profile?.secretaryKind === "enterprise") {
		redirect("/secretary")
	}

	const { accountId } = await params
	return (
		<div className="mx-auto w-full max-w-4xl">
			<BillingAccountDetailContent
				accountId={accountId}
				variant="firm"
				firmBasePath="/secretary/billing-accounts"
			/>
		</div>
	)
}
