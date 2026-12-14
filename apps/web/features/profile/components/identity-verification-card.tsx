"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { toast } from "sonner"

import type { UserProfile } from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import { Button, buttonVariants } from "@/core/components/ui/button"
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/core/components/ui/card"
import { Skeleton } from "@/core/components/ui/skeleton"
import { cn } from "@/core/lib/utils"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"
import { IdentityDecisionNotice } from "@/features/kyc/components/identity-decision-notice"
import { IdentityDuplicateBlockedNotice } from "@/features/kyc/components/identity-duplicate-blocked-notice"
import { useHyperVergeSdk } from "@/features/kyc/hooks/use-hyperverge-sdk"
import { usePendingIdentityStatusRefresh } from "@/features/kyc/hooks/use-pending-identity-status-refresh"
import {
	isIdentityBlockedAsDuplicate,
	isIdentityRenewalPending,
} from "@/features/kyc/lib/identity-renewal-pending"
import {
	identityCustomerNotice,
	identityRenewalCopy,
	PENDING_IDENTITY_DESCRIPTION,
} from "@/features/kyc/lib/identity-reverification-copy"
import {
	KYC_VERIFICATION_COMING_SOON_MESSAGE,
	KYC_VERIFICATION_TEMPORARILY_DISABLED,
} from "@/features/kyc/lib/kyc-verification-gate"
import {
	isProfileGovernmentIdDetailsPending,
	pollProfileAfterKycSuccess,
} from "@/features/kyc/lib/profile-government-id-details-pending"
import { formatGovernmentIdTypeLabel } from "@/features/profile/lib/format-government-id-type-label"

function statusLabel(status: UserProfile["identityStatus"]): string {
	switch (status) {
		case "verified":
			return "Verified"
		case "pending":
			return "In progress"
		case "rejected":
			return "Declined"
		case "expired":
			return "Expired"
		default:
			return "Not started"
	}
}

function formatGovernmentIdExpiry(ymd: string): string {
	const [y, m, d] = ymd.split("-").map(Number)
	if (!y || !m || !d) return ymd
	return new Date(y, m - 1, d).toLocaleDateString(undefined, {
		year: "numeric",
		month: "long",
		day: "numeric",
	})
}

function governmentIdExpiryReminderBadge(profile: UserProfile): {
	label: string
	variant: "destructive" | "secondary"
} | null {
	const validation = profile.governmentIdValidation
	if (!profile.governmentIdExpiry || !validation) return null
	if (validation.blocked) {
		return { label: "ID expired", variant: "destructive" }
	}
	if (validation.status === "expiring" && validation.daysRemaining !== null) {
		const days = validation.daysRemaining
		return {
			label:
				days === 1
					? "Expires in 1 day — renew ID & re-verify"
					: `Expires in ${days} days — renew ID & re-verify`,
			variant: "secondary",
		}
	}
	return null
}

export function IdentityVerificationCard({
	profile,
	onRefetch,
	className,
	variant = "full",
}: {
	profile: UserProfile
	onRefetch: () => void
	className?: string
	variant?: "full" | "status" | "government-id"
}) {
	const profileQ = useAuthProfileMeQuery(profile)
	const hv = useHyperVergeSdk({
		skipExpiryGate: true,
		initialProfile: profile,
		onComplete: () => {
			onRefetch()
		},
	})
	const govIdDetailsPending = isProfileGovernmentIdDetailsPending(profile)
	usePendingIdentityStatusRefresh(profile, onRefetch)

	React.useEffect(() => {
		if (!govIdDetailsPending) return

		void pollProfileAfterKycSuccess(() => profileQ.refetch())
	}, [govIdDetailsPending, profileQ.refetch])
	const renewalPending = isIdentityRenewalPending(profile)
	const duplicateBlocked = isIdentityBlockedAsDuplicate(profile)
	const notice = identityCustomerNotice(profile)

	const govIdBlocked = profile.governmentIdValidation?.blocked === true
	// A submitted verification awaiting review (or finalizing) can't be restarted until it resolves.
	const awaitingReview = profile.identityStatus === "pending" && !duplicateBlocked
	const canStart =
		!awaitingReview &&
		!duplicateBlocked &&
		(profile.identityStatus === "unverified" ||
			profile.identityStatus === "rejected" ||
			profile.identityStatus === "expired" ||
			govIdBlocked)

	const description = KYC_VERIFICATION_TEMPORARILY_DISABLED
		? KYC_VERIFICATION_COMING_SOON_MESSAGE
		: notice
			? ""
			: renewalPending
				? identityRenewalCopy(profile).description
				: profile.identityStatus === "pending"
					? PENDING_IDENTITY_DESCRIPTION
					: profile.identityStatus === "verified"
						? profile.role === "client"
							? "Your identity is verified. You can book appointments, send messages, and manage documents on the platform."
							: profile.role === "admin" || profile.role === "super_admin"
								? "Your identity is verified. You can host commission hearings and access compliance-sensitive admin actions."
								: profile.role === "sub_org_admin"
									? "Your identity is verified. You can review commission applications and host summary hearings."
									: "Your identity is verified. You meet the platform requirements for electronic notarization."
						: profile.role === "client"
							? "Verify your identity with HyperVerge to protect your bookings, messages, and documents on the platform."
							: profile.role === "admin" ||
								  profile.role === "super_admin" ||
								  profile.role === "sub_org_admin"
								? "Complete HyperVerge identity verification before hosting commission hearings or other compliance-sensitive actions."
								: "Complete HyperVerge identity verification to satisfy platform requirements for electronic notarization."

	const managesGovernmentIdExpiry = profile.role === "enp" || profile.role === "client"
	const identityVerified = profile.identityStatus === "verified"

	// A KYC gate (e.g. the locked-notary upload dialog) sends ?returnTo=<path> so the
	// client resumes where they left off once verification lands. Same-app paths only.
	const router = useRouter()
	const searchParams = useSearchParams()
	const rawReturnTo = searchParams.get("returnTo")?.trim() ?? ""
	const returnTo = rawReturnTo.startsWith("/") && !rawReturnTo.startsWith("//") ? rawReturnTo : null
	const verifiedOnMountRef = React.useRef<boolean | null>(null)
	React.useEffect(() => {
		if (verifiedOnMountRef.current === null) {
			verifiedOnMountRef.current = identityVerified
			return
		}
		// Redirect only on the flip to verified during this visit — arriving already
		// verified keeps the profile page open with the Continue button below.
		if (!identityVerified || verifiedOnMountRef.current) return
		verifiedOnMountRef.current = true
		if (returnTo) router.replace(returnTo as Route)
	}, [identityVerified, returnTo, router])
	const govIdReminder = identityVerified ? governmentIdExpiryReminderBadge(profile) : null
	const idTypeLabel =
		formatGovernmentIdTypeLabel(profile.governmentIdType) ||
		profile.governmentIdType?.trim() ||
		null
	const expiryKind = profile.governmentIdExpiryKind
	const idTypeDisplay = idTypeLabel ?? "Not captured"

	const statusSection = (
		<>
			<div className="space-y-1">
				<p className="text-muted-foreground text-xs font-medium">Status</p>
				<div className="flex flex-wrap items-center gap-2">
					<Badge
						variant={duplicateBlocked ? "destructive" : "outline"}
						className={cn(
							"w-fit",
							!duplicateBlocked &&
								profile.identityStatus === "verified" &&
								"border-transparent bg-emerald-100 text-emerald-900 dark:bg-emerald-500/20 dark:text-emerald-100",
							!duplicateBlocked &&
								profile.identityStatus === "pending" &&
								"border-transparent bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-100"
						)}
					>
						{duplicateBlocked ? "Blocked" : statusLabel(profile.identityStatus)}
					</Badge>
					{identityVerified && profile.identityDedupeEnrolled ? (
						<Badge variant="secondary" className="w-fit">
							Face authentication enabled
						</Badge>
					) : null}
				</div>
			</div>
			{notice && !KYC_VERIFICATION_TEMPORARILY_DISABLED ? (
				duplicateBlocked ? (
					<IdentityDuplicateBlockedNotice reference={profile.identityBlockedReference} />
				) : (
					<IdentityDecisionNotice
						text={notice.text}
						className="text-muted-foreground text-sm leading-relaxed"
					/>
				)
			) : null}
			{canStart ? (
				<Button
					type="button"
					size="lg"
					className="min-h-11 w-full sm:w-auto"
					disabled={KYC_VERIFICATION_TEMPORARILY_DISABLED || hv.isLoading}
					onClick={() => {
						if (KYC_VERIFICATION_TEMPORARILY_DISABLED) {
							toast.message("Coming soon", {
								description: KYC_VERIFICATION_COMING_SOON_MESSAGE,
							})
							return
						}
						// launch() resolves only after SDK callback sync + profile refresh
						void hv.launch()
					}}
				>
					{KYC_VERIFICATION_TEMPORARILY_DISABLED
						? "Coming soon"
						: hv.isLoading
							? "Opening verification…"
							: govIdBlocked
								? "Verify with renewed ID"
								: "Start verification"}
				</Button>
			) : null}
			{hv.error && !identityVerified && !duplicateBlocked ? (
				<p className="text-destructive break-words text-xs">{hv.error}</p>
			) : null}
			{identityVerified && returnTo ? (
				<Link
					href={returnTo as Route}
					className={cn(buttonVariants({ size: "lg" }), "min-h-11 w-full sm:w-auto")}
				>
					Continue where you left off
				</Link>
			) : null}
		</>
	)

	const governmentIdSection =
		managesGovernmentIdExpiry && identityVerified ? (
			govIdDetailsPending ? (
				<div
					className="bg-muted/40 space-y-3 rounded-md border px-3 py-2.5"
					aria-busy="true"
					aria-live="polite"
				>
					<div className="space-y-2">
						<Skeleton className="h-3 w-36" />
						<Skeleton className="h-4 w-48" />
					</div>
					<div className="space-y-2">
						<Skeleton className="h-3 w-24" />
						<Skeleton className="h-4 w-40" />
					</div>
					<p className="text-muted-foreground text-xs leading-relaxed">
						Loading ID details from your verification…
					</p>
				</div>
			) : (
				<div className="bg-muted/40 space-y-3 rounded-md border px-3 py-2.5 lg:space-y-2 lg:py-2">
					<div className="space-y-1">
						<p className="text-muted-foreground text-xs font-medium">ID used for verification</p>
						{idTypeLabel ? (
							<p className="text-sm font-medium">{idTypeDisplay}</p>
						) : (
							<Badge
								variant="outline"
								className="w-fit border-transparent bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-100"
							>
								{idTypeDisplay}
							</Badge>
						)}
					</div>
					{expiryKind === "dated" && profile.governmentIdExpiry ? (
						<div className="space-y-1">
							<p className="text-muted-foreground text-xs font-medium">Expiration</p>
							<div className="flex flex-wrap items-center gap-2">
								<p className="text-sm font-medium">
									{formatGovernmentIdExpiry(profile.governmentIdExpiry)}
								</p>
								{govIdReminder ? (
									<Badge variant={govIdReminder.variant} className="w-fit">
										{govIdReminder.label}
									</Badge>
								) : null}
							</div>
							<p className="text-muted-foreground text-xs leading-relaxed">
								This date is set from your verification and cannot be edited here. Complete
								verification again if it does not match your physical ID.
							</p>
						</div>
					) : expiryKind === "none" ? (
						<div className="space-y-1">
							<p className="text-muted-foreground text-xs font-medium">Expiration</p>
							<div className="flex flex-wrap items-center gap-2">
								<p className="text-sm font-medium">No expiration date</p>
								<Badge variant="secondary" className="w-fit">
									No expiration
								</Badge>
							</div>
							<p className="text-muted-foreground text-xs leading-relaxed">
								This ID does not have an expiration date. Captured from your verification.
							</p>
						</div>
					) : (
						<div className="space-y-1">
							<p className="text-muted-foreground text-xs font-medium">Expiration</p>
							<p className="text-muted-foreground text-sm leading-relaxed">
								{profile.governmentIdType?.trim()
									? "We could not read an expiration date from your ID during verification. Run identity verification again with a clear photo of your government-issued ID if your card shows an expiry date."
									: "We could not capture your ID type or expiration from verification. Run identity verification again with a clear photo of your government-issued ID."}
							</p>
						</div>
					)}
				</div>
			)
		) : (
			<p className="text-muted-foreground text-sm leading-relaxed">
				Complete identity verification to capture your government ID type and expiration details.
			</p>
		)

	if (variant === "status") {
		return (
			<Card id="profile-kyc-verification" className={cn("border-border/80 shadow-sm", className)}>
				<CardHeader>
					<CardTitle className="text-base">Identity verification</CardTitle>
					{description ? (
						<CardDescription className="leading-relaxed">{description}</CardDescription>
					) : null}
				</CardHeader>
				<CardContent className="space-y-4 lg:space-y-3">{statusSection}</CardContent>
			</Card>
		)
	}

	if (variant === "government-id") {
		return (
			<Card className={cn("border-border/80 shadow-sm", className)}>
				<CardHeader>
					<CardTitle className="text-base">Government ID</CardTitle>
					<CardDescription className="leading-relaxed">
						ID type and expiration captured from your verification.
					</CardDescription>
				</CardHeader>
				<CardContent>{governmentIdSection}</CardContent>
			</Card>
		)
	}

	return (
		<Card
			id="profile-kyc-verification"
			className={cn("border-border/80 shadow-md lg:gap-3 lg:py-3", className)}
		>
			<CardHeader>
				<CardTitle className="text-base">Identity verification</CardTitle>
				{description ? (
					<CardDescription className="leading-relaxed">{description}</CardDescription>
				) : null}
			</CardHeader>
			<CardContent className="space-y-4 lg:space-y-3">
				{statusSection}
				{managesGovernmentIdExpiry && identityVerified ? (
					<div className="space-y-3 border-t pt-4 lg:space-y-2 lg:pt-3">
						<p className="text-sm font-medium">Government ID</p>
						{governmentIdSection}
					</div>
				) : null}
			</CardContent>
		</Card>
	)
}
