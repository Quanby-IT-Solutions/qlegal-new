import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { AdminForbidden } from "@/features/admin/components/admin-forbidden"
import { loadSessionBootstrap } from "@/features/dashboard/server/load-session-bootstrap"
import { AdminEnpCommissionCertificatesContent } from "@/features/enp-commission-certificate/components/admin-enp-commission-certificates-content"

export const metadata: Metadata = {
	title: "Commission Certificates",
}

export default async function AdminCommissionCertificatesPage() {
	const profile = await loadSessionBootstrap()
	// A null bootstrap is a timeout, not a denial: keep the admin view, without superadmin
	// controls (the backend enforces roles on every action either way).
	if (profile && profile.role !== "admin" && profile.role !== "super_admin") {
		return <AdminForbidden />
	}
	const capabilities = { superAdmin: profile?.role === "super_admin" }

	return (
		<div className="space-y-6">
			<PageHeader
				title="Commission certificates"
				description="Review commission status certificates uploaded by ENP applicants."
			/>
			<AdminEnpCommissionCertificatesContent capabilities={capabilities} />
		</div>
	)
}
