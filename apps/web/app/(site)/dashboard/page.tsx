import type { Metadata } from "next"
import { redirect } from "next/navigation"

import { ClientRedirect } from "@/core/components/client-redirect"
import { isAdminRole } from "@/features/auth/lib/admin-role"
import { shouldRedirectToOnboarding } from "@/features/auth/lib/should-redirect-to-onboarding"
import { DashboardContent } from "@/features/dashboard/components/dashboard-content"
import { DashboardHeader } from "@/features/dashboard/components/dashboard-header"
import { loadDashboardProfile } from "@/features/dashboard/server/load-dashboard-profile"
import { loadSessionBootstrap } from "@/features/dashboard/server/load-session-bootstrap"
import { EnpApplyDemo } from "@/features/guided-tours/components/enp-apply-demo"
import { env } from "@/env"

export const metadata: Metadata = {
	title: "Dashboard",
}

export default async function DashboardPage() {
	const [bootstrap, initialProfile] = await Promise.all([
		loadSessionBootstrap(),
		loadDashboardProfile(),
	])
	const role = bootstrap?.role ?? initialProfile?.role
	if (isAdminRole(role)) {
		redirect("/admin")
	}
	if (role === "secretary") {
		redirect("/secretary")
	}

	const devBypassOnboardingGuard =
		env.NODE_ENV !== "production" && env.NEXT_PUBLIC_CERT_EXAM_DEV_ASSIST === "true"
	const onboardingProfile = bootstrap ?? initialProfile
	if (
		onboardingProfile &&
		shouldRedirectToOnboarding(onboardingProfile) &&
		!devBypassOnboardingGuard
	) {
		return <ClientRedirect to="/onboarding" />
	}

	const isEnp = role === "enp"
	const isEnpDashboard = isEnp

	return (
		<div className="space-y-8">
			<DashboardHeader initialProfile={initialProfile} />
			<DashboardContent initialProfile={initialProfile} />
			{isEnpDashboard ? null : <EnpApplyDemo />}
		</div>
	)
}
