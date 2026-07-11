import type { Metadata } from "next"

import { ClientRedirect } from "@/core/components/client-redirect"
import { PageHeader } from "@/core/components/page-header"
import { shouldRedirectToOnboarding } from "@/features/auth/lib/should-redirect-to-onboarding"
import { DashboardContent } from "@/features/dashboard/components/dashboard-content"
import { EnpApplyDemo } from "@/features/guided-tours/components/enp-apply-demo"
import { StartClientDashboardTourButton } from "@/features/guided-tours/components/start-client-dashboard-tour-button"
import { StartEnpApplyTourButton } from "@/features/guided-tours/components/start-enp-apply-tour-button"
import { StartEnpDashboardTourButton } from "@/features/guided-tours/components/start-enp-dashboard-tour-button"
import { loadDashboardProfile } from "@/features/dashboard/server/load-dashboard-profile"
import { env } from "@/env"

export const metadata: Metadata = {
	title: "Dashboard",
}

export default async function DashboardPage() {
	const initialProfile = await loadDashboardProfile()
	const devBypassOnboardingGuard =
		env.NODE_ENV !== "production" && env.NEXT_PUBLIC_CERT_EXAM_DEV_ASSIST === "true"
	if (initialProfile && shouldRedirectToOnboarding(initialProfile) && !devBypassOnboardingGuard) {
		return <ClientRedirect to="/onboarding" />
	}

	const isEnp = initialProfile?.role === "enp"
	const isEnpDashboard =
		isEnp ||
		initialProfile?.role === "admin" ||
		initialProfile?.role === "super_admin" ||
		initialProfile?.role === "sub_org_admin"

	return (
		<div className="space-y-8">
			<PageHeader
				title={isEnpDashboard ? "ENP Dashboard" : "Dashboard"}
				description={
					isEnpDashboard
						? "Certification, KYC, Supreme Court commission status, and shortcuts to appointments and QuickSign."
						: "Account overview and quick access to your work."
				}
				actions={
					isEnp ? (
						<StartEnpDashboardTourButton />
					) : isEnpDashboard ? undefined : (
						<div className="flex flex-wrap items-center gap-2">
							<StartClientDashboardTourButton />
							<StartEnpApplyTourButton />
						</div>
					)
				}
			/>
			<DashboardContent initialProfile={initialProfile} />
			{isEnpDashboard ? null : <EnpApplyDemo />}
		</div>
	)
}
