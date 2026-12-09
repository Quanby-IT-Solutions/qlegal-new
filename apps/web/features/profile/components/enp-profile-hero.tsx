"use client"

import { InformationCircleIcon, Mail01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import type { UserProfile } from "@repo/contracts"

import { Badge, badgeVariants } from "@/core/components/ui/badge"
import {
	Tooltip,
	TooltipContent,
	TooltipProvider,
	TooltipTrigger,
} from "@/core/components/ui/tooltip"
import { cn } from "@/core/lib/utils"
import { tourAnchors } from "@/features/guided-tours/lib/tour-ids"
import {
	accountRoleBadgeLabel,
	resolveProfileAccountRoleBadge,
} from "@/features/profile/lib/account-role-badge"
import { TokensContent } from "@/features/tokens/components/tokens-content"

import { EnpNotarialSealBesideName } from "./enp-notarial-seal-card"
import { ProfileAvatarUploader } from "./profile-avatar-uploader"

function accountTypeTooltip(badge: ReturnType<typeof resolveProfileAccountRoleBadge>): string {
	switch (badge) {
		case "enp":
			return "Electronic Notary Public account with access to appointments, notarial book, and document signing."
		case "lawyer":
			return "Lawyer account — consultation-only. Enter Roll Number and NPN and keep a valid commission to unlock notarization as an ENP."
		case "client":
			return "Client account for booking notarizations and managing your documents."
	}
}

export function EnpProfileHero({
	profile,
	className,
}: {
	profile: UserProfile
	className?: string
}) {
	const accountBadge = resolveProfileAccountRoleBadge(profile)
	const badgeLabel = accountRoleBadgeLabel(accountBadge)
	/** Qredits are ENP/lawyer portal only — never on client-role profiles. */
	const showQredits = profile.role === "enp"

	return (
		<section className={cn("space-y-5 py-2", className)}>
			<div className="flex min-w-0 flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
				<div className="flex min-w-0 flex-col gap-5 sm:flex-row sm:items-center">
					<ProfileAvatarUploader
						name={profile.name}
						avatarUrl={profile.avatarUrl}
						className="size-32 text-4xl md:size-36"
					/>

					<div className="min-w-0 space-y-3">
						<div className="min-w-0">
							<h1 className="font-poppins text-foreground text-3xl font-semibold tracking-normal md:text-4xl">
								{profile.name}
							</h1>
							{accountBadge === "lawyer" ? (
								<p className="text-muted-foreground mt-1.5 text-sm leading-relaxed">
									Consultation practice · clients book you when booking a consultation
								</p>
							) : null}
							<div className="text-muted-foreground mt-2 flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-sm">
								<span className="inline-flex min-w-0 items-center gap-1.5">
									<HugeiconsIcon icon={Mail01Icon} strokeWidth={1.8} className="size-4 shrink-0" />
									<span className="min-w-0 [overflow-wrap:anywhere]">{profile.email}</span>
								</span>
							</div>
						</div>

						<div className="flex flex-wrap items-center gap-2">
							<TooltipProvider delay={200}>
								<Tooltip>
									<TooltipTrigger
										render={
											<button
												id={tourAnchors.profileAccountType}
												type="button"
												aria-label={`${badgeLabel} account type details`}
												className={cn(
													badgeVariants({ variant: "secondary" }),
													"h-7 gap-1.5 px-3 text-sm font-semibold"
												)}
											/>
										}
									>
										{badgeLabel}
										<HugeiconsIcon
											icon={InformationCircleIcon}
											strokeWidth={2}
											className="size-3.5"
										/>
									</TooltipTrigger>
									<TooltipContent side="bottom" align="start" className="max-w-72 p-3">
										<p className="text-background/90 text-xs leading-relaxed">
											{accountTypeTooltip(accountBadge)}
										</p>
									</TooltipContent>
								</Tooltip>
							</TooltipProvider>
							{profile.subOrgName ? (
								<Badge variant="outline" className="h-7 px-3 text-sm font-medium">
									{profile.subOrgName}
								</Badge>
							) : null}
						</div>
					</div>
				</div>
				{accountBadge === "enp" ? <EnpNotarialSealBesideName profile={profile} /> : null}
			</div>

			{showQredits ? <TokensContent role="enp" variant="summary" /> : null}
		</section>
	)
}
