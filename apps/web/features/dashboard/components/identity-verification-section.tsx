"use client"

import Link from "next/link"
import { Shield01FreeIcons } from "@hugeicons/core-free-icons"

import type { UserProfile } from "@repo/contracts"

import { brand } from "@/core/brand/brand"
import { Badge } from "@/core/components/ui/badge"
import { buttonVariants } from "@/core/components/ui/button"
import { cn } from "@/core/lib/utils"
import { IdentityDuplicateBlockedNotice } from "@/features/kyc/components/identity-duplicate-blocked-notice"
import { isIdentityBlockedAsDuplicate } from "@/features/kyc/lib/identity-renewal-pending"
import { identityReverificationBadgeLabel } from "@/features/kyc/lib/identity-reverification-copy"
import { profilePath } from "@/features/profile/lib/profile-routes"

import { BentoSectionTitle } from "./enp-dashboard-bento"
import { GovernmentIdCardIllustration } from "./government-id-card-illustration"

function identityStatusLabel(status: UserProfile["identityStatus"]): string {
	switch (status) {
		case "verified":
			return "Verified"
		case "pending":
			return "Under review"
		case "rejected":
			return "Declined"
		case "expired":
			return "Expired"
		default:
			return "Not verified"
	}
}

function identityStatusTone(
	status: UserProfile["identityStatus"]
): "default" | "secondary" | "destructive" | "outline" {
	switch (status) {
		case "verified":
			return "default"
		case "pending":
			return "secondary"
		case "rejected":
		case "expired":
			return "destructive"
		default:
			return "outline"
	}
}

function identitySteps(profile: UserProfile) {
	const verified = profile.identityStatus === "verified"
	const pending = profile.identityStatus === "pending"
	return [
		{ label: "Liveness check", done: verified || pending },
		{ label: "Government ID upload", done: verified || pending },
		{ label: "Identity verification", done: verified },
	]
}

function identityDescription(profile: UserProfile): string {
	const isVerified = profile.identityStatus === "verified"
	if (profile.role === "enp") {
		return isVerified
			? `Your identity is verified. You can perform electronic notarization and manage your ENP practice on ${brand.shortName}.`
			: "Complete liveness check and upload a valid government ID to unlock notarization and registry features."
	}
	return isVerified
		? "Your identity is verified. You can book notaries and use secure messaging."
		: "Complete liveness check and upload a valid government ID to book sessions and message your notary."
}

export function IdentityVerificationSection({ profile }: { profile: UserProfile }) {
	const kycHref = profilePath(profile.role, { focus: "kyc" })
	const steps = identitySteps(profile)
	const isVerified = profile.identityStatus === "verified"
	const duplicateBlocked = isIdentityBlockedAsDuplicate(profile)

	return (
		<section className="space-y-3">
			<BentoSectionTitle icon={Shield01FreeIcons}>Identity verification</BentoSectionTitle>
			<Link
				href={kycHref}
				className="focus-visible:ring-primary focus-visible:ring-offset-background block rounded-xl focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none"
			>
				<div className="border-border hover:border-primary/30 bg-card flex flex-col gap-6 rounded-xl border p-5 shadow-sm transition-colors sm:p-6 lg:flex-row lg:items-center lg:gap-10">
					<div className="flex shrink-0 justify-center lg:justify-start">
						<GovernmentIdCardIllustration name={profile.name} status={profile.identityStatus} />
					</div>

					<div className="min-w-0 flex-1 space-y-4">
						<div className="flex flex-wrap items-center gap-2">
							<Badge
								variant={
									duplicateBlocked ? "destructive" : identityStatusTone(profile.identityStatus)
								}
							>
								{duplicateBlocked ? "Blocked" : identityStatusLabel(profile.identityStatus)}
							</Badge>
							{isVerified && identityReverificationBadgeLabel(profile) ? (
								<Badge variant="outline">{identityReverificationBadgeLabel(profile)}</Badge>
							) : null}
						</div>

						{duplicateBlocked ? (
							<IdentityDuplicateBlockedNotice
								reference={profile.identityBlockedReference}
								showSupportLink={false}
							/>
						) : (
							<p className="text-muted-foreground text-sm leading-relaxed">
								{identityDescription(profile)}
							</p>
						)}

						<ul className="divide-border divide-y rounded-lg border">
							{steps.map(step => (
								<li
									key={step.label}
									className="flex items-center justify-between gap-3 px-4 py-3 text-sm"
								>
									<span className="text-muted-foreground">{step.label}</span>
									<span
										className={cn(
											"font-medium",
											step.done
												? "text-emerald-600 dark:text-emerald-400"
												: "text-amber-600 dark:text-amber-400"
										)}
									>
										{step.done ? "Complete" : "Pending"}
									</span>
								</li>
							))}
						</ul>

						<span className={buttonVariants({ variant: "outline", size: "sm" })}>
							{profile.role === "enp" && isVerified
								? "Redo KYC in profile"
								: "Manage verification in profile"}
						</span>
					</div>
				</div>
			</Link>
		</section>
	)
}
