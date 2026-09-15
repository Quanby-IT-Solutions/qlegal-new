import type { UserProfile } from "@repo/contracts"

import { PageHeader } from "@/core/components/page-header"
import { ClientDashboardGuidesMenu } from "@/features/guided-tours/components/client-dashboard-guides-menu"
import { StartEnpDashboardTourButton } from "@/features/guided-tours/components/start-enp-dashboard-tour-button"
import { ApplyAsEnpButton } from "@/features/navigation/components/apply-as-enp-button"

export function DashboardHeader({ initialProfile }: { initialProfile: UserProfile | null }) {
	const isEnp = initialProfile?.role === "enp"
	const firstName = initialProfile?.name?.trim().split(/\s+/)[0]
	const welcomeTitle = firstName ? `Welcome back, ${firstName}` : "Welcome back"

	return (
		<PageHeader
			title={welcomeTitle}
			description={
				isEnp
					? "Certification, KYC, Supreme Court commission status, and shortcuts to appointments and IEN sessions."
					: undefined
			}
			actions={
				isEnp ? (
					<StartEnpDashboardTourButton />
				) : (
					<>
						<div
							aria-label="Dashboard mobile quick actions"
							className="mt-3 flex w-full items-center justify-center sm:hidden"
						>
							<div className="border-border/70 bg-background/95 flex w-full items-center justify-center gap-2 rounded-lg border p-3 shadow-sm">
								<ApplyAsEnpButton
									id="dashboard-mobile-enp-apply-btn"
									profile={initialProfile}
									visibility="mobile"
									className="h-7 gap-1 rounded-[min(var(--radius-md),12px)] px-2.5 text-[0.8rem] font-medium"
								/>
								<span aria-hidden="true" className="text-muted-foreground/60">
									|
								</span>
								<ClientDashboardGuidesMenu />
							</div>
						</div>
						<div
							aria-label="Dashboard quick actions"
							className="hidden items-center justify-center gap-2 sm:flex"
						>
							<ClientDashboardGuidesMenu />
						</div>
					</>
				)
			}
		/>
	)
}
