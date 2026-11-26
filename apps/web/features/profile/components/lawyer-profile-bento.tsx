"use client"

import type { ReactNode } from "react"
import {
	Calendar03Icon,
	CheckmarkCircle02Icon,
	UserIcon,
	UserMultiple02Icon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import type { UserProfile } from "@repo/contracts"

import { cn } from "@/core/lib/utils"
import { EnpProfileHero } from "@/features/profile/components/enp-profile-hero"
import { ProfileSectionTabs } from "@/features/profile/components/profile-section-tabs"
import type { ProfileTabId } from "@/features/profile/lib/profile-tabs"

function SectionLabel({
	icon,
	children,
	hint,
}: {
	icon: React.ComponentProps<typeof HugeiconsIcon>["icon"]
	children: ReactNode
	hint?: string
}) {
	return (
		<div className="flex flex-wrap items-end justify-between gap-2">
			<div className="text-muted-foreground flex items-center gap-2 text-xs font-semibold tracking-wide uppercase">
				<HugeiconsIcon icon={icon} className="size-3.5" strokeWidth={2} />
				{children}
			</div>
			{hint ? (
				<p className="text-muted-foreground max-w-md text-xs leading-relaxed">{hint}</p>
			) : null}
		</div>
	)
}

function BentoCell({ className, children }: { className?: string; children: ReactNode }) {
	return <div className={cn("min-h-0 min-w-0", className)}>{children}</div>
}

/**
 * Lawyer profile layout — tabbed bento sections with a clear job each:
 * readiness, account details, feedback, and consultation schedule.
 */
export function LawyerProfileBento({
	profile,
	upgradeCta,
	identityCard,
	commissionCertificateCard,
	scheduleCard,
	personalInformationCard,
	credentialsCard,
	bionoteCard,
	publicPageCard,
	servicesCard,
	specializationsCard,
	reviewsCard,
	sectionTabs,
	sectionTab,
	onSectionTabChange,
	className,
}: {
	profile: UserProfile
	upgradeCta: ReactNode
	identityCard: ReactNode
	commissionCertificateCard?: ReactNode
	scheduleCard: ReactNode
	personalInformationCard: ReactNode
	credentialsCard: ReactNode
	bionoteCard?: ReactNode
	/** Link to the public page `/u/{id}`; shown to ENPs and lawyers, not clients. */
	publicPageCard?: ReactNode
	/** Notarization, consultation, or both. */
	servicesCard?: ReactNode
	specializationsCard?: ReactNode
	reviewsCard: ReactNode
	sectionTabs: readonly ProfileTabId[]
	sectionTab: ProfileTabId
	onSectionTabChange: (tab: ProfileTabId) => void
	className?: string
}) {
	return (
		<div className={cn("flex flex-col gap-8", className)}>
			<header className="border-border/60 from-primary/[0.04] via-background to-background relative overflow-hidden rounded-2xl border bg-gradient-to-br px-5 py-6 sm:px-7 sm:py-7">
				<div
					className="pointer-events-none absolute inset-y-0 right-0 w-1/3 opacity-[0.07]"
					aria-hidden
					style={{
						backgroundImage:
							"radial-gradient(circle at 30% 40%, var(--primary) 0.9px, transparent 1px)",
						backgroundSize: "18px 18px",
					}}
				/>
				<div className="relative space-y-4">
					<div className="space-y-1">
						<p className="text-primary text-[0.6875rem] font-semibold tracking-[0.14em] uppercase">
							Lawyer portal · Profile
						</p>
						<p className="text-muted-foreground max-w-2xl text-sm leading-relaxed">
							Manage how clients find and book you for remote consultations. Notarization stays
							locked until Roll Number, NPN, and a valid commission are on file.
						</p>
					</div>
					<EnpProfileHero profile={profile} />
				</div>
			</header>

			<ProfileSectionTabs
				tabs={sectionTabs}
				value={sectionTab}
				onValueChange={onSectionTabChange}
				panels={{
					"overview": <p className="sr-only">Your profile overview.</p>,
					"practice-readiness": (
						<section className="space-y-3" aria-labelledby="lawyer-profile-readiness">
							<SectionLabel
								icon={CheckmarkCircle02Icon}
								hint="Verify identity and track your ENP path"
							>
								<span id="lawyer-profile-readiness">Practice readiness</span>
							</SectionLabel>
							<div className="grid items-start gap-4 lg:grid-cols-2">
								<div className="flex min-w-0 flex-col gap-4">
									<BentoCell>{identityCard}</BentoCell>
									{commissionCertificateCard ? (
										<BentoCell>{commissionCertificateCard}</BentoCell>
									) : null}
								</div>
								<BentoCell>{upgradeCta}</BentoCell>
							</div>
						</section>
					),
					"your-details": (
						<section className="space-y-3" aria-labelledby="lawyer-profile-details">
							<SectionLabel icon={UserIcon} hint="Personal details and credentials clients trust">
								<span id="lawyer-profile-details">Your details</span>
							</SectionLabel>
							<div className="flex min-w-0 flex-col gap-4">
								<BentoCell>{personalInformationCard}</BentoCell>
								{publicPageCard ? <BentoCell>{publicPageCard}</BentoCell> : null}
								{bionoteCard ? <BentoCell>{bionoteCard}</BentoCell> : null}
								{credentialsCard ? <BentoCell>{credentialsCard}</BentoCell> : null}
								{servicesCard ? <BentoCell>{servicesCard}</BentoCell> : null}
								{specializationsCard ? <BentoCell>{specializationsCard}</BentoCell> : null}
							</div>
						</section>
					),
					"client-feedback": (
						<section className="space-y-3" aria-labelledby="lawyer-profile-feedback">
							<SectionLabel
								icon={UserMultiple02Icon}
								hint="Ratings and comments from completed sessions"
							>
								<span id="lawyer-profile-feedback">Client feedback</span>
							</SectionLabel>
							<BentoCell>{reviewsCard}</BentoCell>
						</section>
					),
					"consultation-booking": (
						<section className="space-y-3" aria-labelledby="lawyer-profile-schedule">
							<SectionLabel
								icon={Calendar03Icon}
								hint="Open and block times — clients see these when booking a consultation"
							>
								<span id="lawyer-profile-schedule">Consultation booking</span>
							</SectionLabel>
							<BentoCell>{scheduleCard}</BentoCell>
						</section>
					),
				}}
			/>
		</div>
	)
}
