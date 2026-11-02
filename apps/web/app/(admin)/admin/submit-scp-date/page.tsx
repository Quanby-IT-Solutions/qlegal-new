import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { AdminScpSubmitDateContent } from "@/features/admin/components/admin-scp-submit-date-content"
import { denyUnlessBootstrapRole } from "@/features/auth/lib/deny-unless-bootstrap-role"
import { loadSessionBootstrap } from "@/features/dashboard/server/load-session-bootstrap"

export const metadata: Metadata = {
	title: "Submit SCP Date",
}

export default async function AdminSubmitScpDatePage() {
	const profile = await loadSessionBootstrap()
	const denied = denyUnlessBootstrapRole(profile, "super_admin")
	if (denied) return denied

	return (
		<div className="space-y-6">
			<PageHeader
				title="Submit SCP Date"
				description="Choose the day an electronic notary can upload that month's notarial book to the Supreme Court. Until then, the book waits for the month to end."
			/>
			<AdminScpSubmitDateContent />
		</div>
	)
}
