"use client"

import { BookNotarizationTourLauncher } from "@/features/guided-tours/components/book-notarization-tour-launcher"
import { ClientDashboardTourLauncher } from "@/features/guided-tours/components/client-dashboard-tour-launcher"
import { EnpDashboardTourLauncher } from "@/features/guided-tours/components/enp-dashboard-tour-launcher"
import { IenLiveEnpTourLauncher } from "@/features/guided-tours/components/ien-live-enp-tour-launcher"
import { NotarialBookTourLauncher } from "@/features/guided-tours/components/notarial-book-tour-launcher"
import { GUIDED_TOURS_ENABLED } from "@/features/guided-tours/lib/guided-tours-enabled"
import type { SiteRole } from "@/features/navigation/nav-config"

export function GuidedTourLaunchers({ role }: { role: SiteRole | null }) {
	if (!GUIDED_TOURS_ENABLED) return null
	const activeRole = role || "client"
	const isEnpRole = activeRole === "enp" || activeRole === "attorney_enp"
	const isClientRole = activeRole === "client"

	if (!isClientRole && !isEnpRole) return null

	return (
		<>
			{isClientRole ? <ClientDashboardTourLauncher /> : null}
			{isClientRole ? <BookNotarizationTourLauncher /> : null}
			{isEnpRole ? <EnpDashboardTourLauncher /> : null}
			{isEnpRole ? <IenLiveEnpTourLauncher /> : null}
			{isEnpRole ? <NotarialBookTourLauncher /> : null}
		</>
	)
}
