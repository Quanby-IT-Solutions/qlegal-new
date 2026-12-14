import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { AdminPaymongoChildAccountsContent } from "@/features/admin/components/admin-paymongo-child-accounts-content"
import { denyUnlessBootstrapRole } from "@/features/auth/lib/deny-unless-bootstrap-role"
import { loadSessionBootstrap } from "@/features/dashboard/server/load-session-bootstrap"

export const metadata: Metadata = {
	title: "PayMongo accounts",
}

export default async function AdminPaymongoChildAccountsPage() {
	const profile = await loadSessionBootstrap()
	const denied = denyUnlessBootstrapRole(profile, ["admin", "super_admin"])
	if (denied) return denied

	return (
		<div className="space-y-6">
			<PageHeader
				title="PayMongo accounts"
				description="Link each ENP to their PayMongo child account under Quanby so quote payments settle to the ENP."
			/>
			<AdminPaymongoChildAccountsContent />
		</div>
	)
}
