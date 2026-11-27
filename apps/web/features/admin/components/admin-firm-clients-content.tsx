"use client"

import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"
import { EnterpriseClientsPanel } from "@/features/enterprises/components/enterprise-clients-panel"

/** `/admin/clients` for an enterprise admin: their own enterprise only (never a parent's). */
export function AdminFirmClientsContent() {
	const profileQ = useAuthProfileMeQuery()
	const firm = profileQ.data?.firmBranding ?? null

	if (profileQ.isLoading) {
		return <p className="text-muted-foreground text-sm">Loading clients…</p>
	}

	if (!firm?.subOrgId) {
		return (
			<p className="text-muted-foreground text-sm">
				Clients will appear after your enterprise is set up.
			</p>
		)
	}

	return <EnterpriseClientsPanel enterpriseId={firm.subOrgId} enterpriseName={firm.name} />
}
