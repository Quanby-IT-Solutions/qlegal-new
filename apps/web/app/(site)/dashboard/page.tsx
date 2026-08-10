import type { Metadata } from "next"
import { redirect } from "next/navigation"

import { ClientRedirect } from "@/core/components/client-redirect"
import { PageHeader } from "@/core/components/page-header"
import { isAdminRole } from "@/features/auth/lib/admin-role"
import { shouldRedirectToOnboarding } from "@/features/auth/lib/should-redirect-to-onboarding"
import { DashboardContent } from "@/features/dashboard/components/dashboard-content"
import { loadDashboardProfile } from "@/features/dashboard/server/load-dashboard-profile"
import { ClientDashboardGuidesMenu } from "@/features/guided-tours/components/client-dashboard-guides-menu"
import { EnpApplyDemo } from "@/features/guided-tours/components/enp-apply-demo"
import { StartEnpDashboardTourButton } from "@/features/guided-tours/components/start-enp-dashboard-tour-button"
import { env } from "@/env"

export const metadata: Metadata = {
	title: "Dashboard",
}

export default async function DashboardPage() {
	const initialProfile = await loadDashboardProfile()
	if (isAdminRole(initialProfile?.role)) {
		redirect("/admin")
	}
	if (initialProfile?.role === "secretary") {
		redirect("/secretary")
	}

	const devBypassOnboardingGuard =
		env.NODE_ENV !== "production" && env.NEXT_PUBLIC_CERT_EXAM_DEV_ASSIST === "true"
	if (initialProfile && shouldRedirectToOnboarding(initialProfile) && !devBypassOnboardingGuard) {
		return <ClientRedirect to="/onboarding" />
	}

	const isEnp = initialProfile?.role === "enp"
	const isEnpDashboard = isEnp
	const firstName = initialProfile?.name?.trim().split(/\s+/)[0]
	const welcomeTitle = firstName ? `Welcome back, ${firstName}` : "Welcome back"

	return (
		<div className="space-y-8">
			<PageHeader
				title={welcomeTitle}
				description={
					isEnpDashboard
						? "Certification, KYC, Supreme Court commission status, and shortcuts to appointments and QuickSign."
						: undefined
				}
				actions={
					isEnp ? (
						<StartEnpDashboardTourButton />
					) : isEnpDashboard ? undefined : (
						<ClientDashboardGuidesMenu />
					)
				}
			/>
			<DashboardContent initialProfile={initialProfile} />
			{isEnpDashboard ? null : <EnpApplyDemo />}
		</div>
	)
}
