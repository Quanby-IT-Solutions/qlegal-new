import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { AdminEnpNotarialBooksContent } from "@/features/admin/components/admin-enp-notarial-books-content"
import { denyUnlessBootstrapRole } from "@/features/auth/lib/deny-unless-bootstrap-role"
import { loadSessionBootstrap } from "@/features/dashboard/server/load-session-bootstrap"

export const metadata: Metadata = {
	title: "ENP notarial books",
}

export default async function AdminEnpNotarialBooksPage() {
	const profile = await loadSessionBootstrap()
	const denied = denyUnlessBootstrapRole(profile, "super_admin")
	if (denied) return denied

	return (
		<div className="space-y-6">
			<PageHeader
				title="ENP notarial books"
				description="See which ENPs already submitted each monthly book, then open a ledger and export the same register they print."
			/>
			<AdminEnpNotarialBooksContent />
		</div>
	)
}
