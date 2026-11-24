import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { AdminFreeQreditsContent } from "@/features/admin/components/admin-free-qredits-content"
import { denyUnlessBootstrapRole } from "@/features/auth/lib/deny-unless-bootstrap-role"
import { loadSessionBootstrap } from "@/features/dashboard/server/load-session-bootstrap"

export const metadata: Metadata = {
	title: "Free Qredits",
}

export default async function AdminFreeQreditsPage() {
	const profile = await loadSessionBootstrap()
	const denied = denyUnlessBootstrapRole(profile, "super_admin")
	if (denied) return denied

	return (
		<div className="space-y-6">
			<PageHeader
				title="Free Qredits"
				description="See which ENPs hold complimentary free Qredits and how free vs purchased Qredits were spent."
			/>
			<AdminFreeQreditsContent />
		</div>
	)
}
