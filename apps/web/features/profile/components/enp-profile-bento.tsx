"use client"

import type { ReactNode } from "react"
import {
	Calendar03Icon,
	CheckmarkCircle02Icon,
	File01Icon,
	QuillWrite01Icon,
	UserIcon,
	UserMultiple02Icon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import type { UserProfile } from "@repo/contracts"

import { cn } from "@/core/lib/utils"
import { EnpProfileHero } from "@/features/profile/components/enp-profile-hero"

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
 * ENP profile layout — bento sections with a clear job each:
 * readiness → account details / feedback → availability → notarial act.
 */
export function EnpProfileBento({
	profile,
	completeCta,
	identityCard,
	scheduleCard,
	personalInformationCard,
	credentialsCard,
	taxCard,
	qreditsPaymentCard,
	servicesCard,
	specializationsCard,
	bionoteCard,
	publicPageCard,
	paymentPolicyCard,
	reviewsCard,
	attestationCard,
	documentTypesCard,
	actRatesCard,
	firmInviteCard,
	signatureCard,
	className,
}: {
	profile: UserProfile
	completeCta: ReactNode
	identityCard: ReactNode
	scheduleCard: ReactNode
	personalInformationCard: ReactNode
	credentialsCard: ReactNode
	taxCard?: ReactNode
	qreditsPaymentCard?: ReactNode
	/** What this ENP offers: notarization, consultation, or both. */
	servicesCard?: ReactNode
	specializationsCard?: ReactNode
	bionoteCard?: ReactNode
	/** Link to the public page `/u/{id}`; shown to ENPs and lawyers, not clients. */
	publicPageCard?: ReactNode
	paymentPolicyCard?: ReactNode
	reviewsCard: ReactNode
	attestationCard: ReactNode
	documentTypesCard: ReactNode
	actRatesCard?: ReactNode
	firmInviteCard?: ReactNode
	/** Saved notarization signature for this ENP. */
	signatureCard?: ReactNode
	className?: string
}) {
	const hasCompleteCta = Boolean(completeCta)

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
							ENP portal · Profile
						</p>
						<p className="text-muted-foreground max-w-2xl text-sm leading-relaxed">
							Manage credentials, availability, and how clients find you for electronic
							notarization. Keep Roll Number, NPN, and commission current for your seal and registry
							sync.
						</p>
					</div>
					<EnpProfileHero profile={profile} />
				</div>
			</header>

			<section className="space-y-3" aria-labelledby="enp-profile-readiness">
				<SectionLabel
					icon={CheckmarkCircle02Icon}
					hint="Verify identity and finish notarial credentials"
				>
					<span id="enp-profile-readiness">Practice readiness</span>
				</SectionLabel>
				<div
					className={cn(
						"grid items-start gap-4",
						hasCompleteCta ? "lg:grid-cols-2" : "lg:grid-cols-1"
					)}
				>
					<BentoCell>{identityCard}</BentoCell>
					{hasCompleteCta ? <BentoCell>{completeCta}</BentoCell> : null}
				</div>
			</section>

			<section className="space-y-3" aria-labelledby="enp-profile-details">
				<SectionLabel icon={UserIcon} hint="Personal details and credentials on your seal">
					<span id="enp-profile-details">Your details</span>
				</SectionLabel>
				<div className="grid items-start gap-4 lg:grid-cols-12">
					<div className="flex min-w-0 flex-col gap-4 lg:col-span-7">
						<BentoCell>{personalInformationCard}</BentoCell>
						{publicPageCard ? <BentoCell>{publicPageCard}</BentoCell> : null}
						{bionoteCard ? <BentoCell>{bionoteCard}</BentoCell> : null}
						{paymentPolicyCard ? <BentoCell>{paymentPolicyCard}</BentoCell> : null}
						{credentialsCard ? <BentoCell>{credentialsCard}</BentoCell> : null}
						{taxCard ? <BentoCell>{taxCard}</BentoCell> : null}
						{qreditsPaymentCard ? <BentoCell>{qreditsPaymentCard}</BentoCell> : null}
						{servicesCard ? <BentoCell>{servicesCard}</BentoCell> : null}
						{specializationsCard ? <BentoCell>{specializationsCard}</BentoCell> : null}
					</div>
					<aside className="min-w-0 lg:col-span-5">
						<div className="mb-3 flex items-center gap-2 lg:hidden">
							<HugeiconsIcon
								icon={UserMultiple02Icon}
								className="text-muted-foreground size-3.5"
								strokeWidth={2}
							/>
							<p className="text-muted-foreground text-xs font-semibold tracking-wide uppercase">
								Client feedback
							</p>
						</div>
						<BentoCell className="lg:sticky lg:top-24">{reviewsCard}</BentoCell>
					</aside>
				</div>
			</section>

			{signatureCard ? (
				<section className="space-y-3" aria-labelledby="enp-profile-signature">
					<SectionLabel
						icon={QuillWrite01Icon}
						hint="Used when you sign a notarization. Draw, type, or upload a PNG or JPG."
					>
						<span id="enp-profile-signature">Signature</span>
					</SectionLabel>
					<BentoCell>{signatureCard}</BentoCell>
				</section>
			) : null}

			<section className="space-y-3" aria-labelledby="enp-profile-schedule">
				<SectionLabel
					icon={Calendar03Icon}
					hint="Switch between notarization and consultation hours"
				>
					<span id="enp-profile-schedule">Availability</span>
				</SectionLabel>
				<BentoCell>{scheduleCard}</BentoCell>
			</section>

			<section className="space-y-3" aria-labelledby="enp-profile-toolkit">
				<SectionLabel
					icon={File01Icon}
					hint="Attestation wording, document and notarial act prices, and firm client invite"
				>
					<span id="enp-profile-toolkit">Notarial Act</span>
				</SectionLabel>
				<div className="grid items-start gap-4 lg:grid-cols-2">
					<BentoCell>{attestationCard}</BentoCell>
					<div className="flex min-w-0 flex-col gap-4">
						{actRatesCard ? <BentoCell>{actRatesCard}</BentoCell> : null}
						<BentoCell>{documentTypesCard}</BentoCell>
					</div>
					{firmInviteCard ? (
						<BentoCell className="lg:col-span-2">{firmInviteCard}</BentoCell>
					) : null}
				</div>
			</section>
		</div>
	)
}
