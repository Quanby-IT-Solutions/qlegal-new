import type { Metadata } from "next"

import { can } from "@repo/contracts"

import { PageHeader } from "@/core/components/page-header"
import { AdminForbidden } from "@/features/admin/components/admin-forbidden"
import { loadSessionBootstrap } from "@/features/dashboard/server/load-session-bootstrap"
import { AdminEnpCommissionCertificatesContent } from "@/features/enp-commission-certificate/components/admin-enp-commission-certificates-content"
// Not from the "use client" module: a server component can't call a client export (React #441).
import { certificateCapabilitiesFrom } from "@/features/enp-commission-certificate/lib/certificate-capabilities"

export const metadata: Metadata = {
	title: "Commission Certificates",
}

export default async function AdminCommissionCertificatesPage() {
	const profile = await loadSessionBootstrap()
	// A null bootstrap is a timeout, not a denial: keep the review view without the revoke,
	// re-approve and NPN controls (the backend enforces roles on every action either way).
	// T-008 §6: capability checks; Admin, Super Admin and Operations Admin review certificates.
	if (profile && !can(profile.role, "certificates.review")) {
		return <AdminForbidden />
	}
	const capabilities = certificateCapabilitiesFrom(profile?.capabilities)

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
