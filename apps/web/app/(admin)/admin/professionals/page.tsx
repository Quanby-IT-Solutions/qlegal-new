import { Suspense } from "react"
import type { Metadata } from "next"

import { can } from "@repo/contracts"

import { PageHeader } from "@/core/components/page-header"
import { AdminForbidden } from "@/features/admin/components/admin-forbidden"
import { AdminProfessionalsListContent } from "@/features/admin/professionals/components/admin-professionals-list-content"
import { loadSessionBootstrap } from "@/features/dashboard/server/load-session-bootstrap"

export const metadata: Metadata = {
	title: "Professionals",
}

/** T-008 design §8: Super Admin and Operations Admin (`professionals.view`). */
export default async function AdminProfessionalsPage() {
	const profile = await loadSessionBootstrap()
	// A null bootstrap is a timeout, not a denial; the backend enforces roles either way.
	if (profile && !can(profile.role, "professionals.view")) return <AdminForbidden />

	return (
		<div className="space-y-6">
			<PageHeader
				title="Professionals"
				description="Lawyers and ENPs with their credentials and documents."
			/>
			<Suspense fallback={null}>
				<AdminProfessionalsListContent />
			</Suspense>
		</div>
	)
}
