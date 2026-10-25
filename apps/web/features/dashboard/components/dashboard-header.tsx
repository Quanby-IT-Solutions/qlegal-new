import type { UserProfile } from "@repo/contracts"

import { PageHeader } from "@/core/components/page-header"
import { StartEnpDashboardTourButton } from "@/features/guided-tours/components/start-enp-dashboard-tour-button"

function welcomeTitleFromProfile(profile: UserProfile | null): string {
	const parts = profile?.name?.trim().split(/\s+/).filter(Boolean) ?? []

	if (profile?.role === "enp") {
		const lastName =
			profile.lastName?.trim() || (parts.length > 1 ? parts[parts.length - 1] : parts[0])
		return lastName ? `Welcome back, Atty ${lastName}` : "Welcome back"
	}

	const clientName = [profile?.firstName?.trim(), profile?.lastName?.trim()]
		.filter(Boolean)
		.join(" ")
	if (clientName) return `Welcome back, ${clientName}`
	if (parts.length === 0) return "Welcome back"
	return `Welcome back, ${parts[0]}`
}

export function DashboardHeader({ initialProfile }: { initialProfile: UserProfile | null }) {
	if (initialProfile?.role !== "enp") return null

	return (
		<PageHeader
			title={welcomeTitleFromProfile(initialProfile)}
			description="Certification, KYC, Supreme Court commission status, and shortcuts to appointments and IEN sessions."
			actions={<StartEnpDashboardTourButton />}
		/>
	)
}
