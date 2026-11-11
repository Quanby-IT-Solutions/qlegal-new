"use client"

import * as React from "react"
import Link from "next/link"
import { Alert02FreeIcons, AlertCircleFreeIcons } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import type { UserProfile } from "@repo/contracts"

import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
} from "@/core/components/ui/alert-dialog"
import { buttonVariants } from "@/core/components/ui/button"
import { cn } from "@/core/lib/utils"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"
import {
	useDismissGovernmentIdExpiryWarningMutation,
	useSnoozeGovernmentIdExpiryWarningMutation,
} from "@/features/dashboard/api/government-id-validation.hooks"
import { governmentIdExpiringBannerMessage } from "@/features/dashboard/lib/expiry-header-banner-items"

type WarningUrgency = "moderate" | "high" | "critical"

/** Hide the blocked KYC modal for 24h after dismiss (survives refresh). */
const BLOCKED_DIALOG_DISMISS_PREFIX = "ql-gov-id-blocked-dialog-dismissed-until:"
const BLOCKED_DIALOG_DISMISS_MS = 24 * 60 * 60 * 1000

function blockedDialogDismissKey(userId: string) {
	return `${BLOCKED_DIALOG_DISMISS_PREFIX}${userId}`
}

function readBlockedDialogDismissed(userId: string): boolean {
	if (typeof localStorage === "undefined") return false
	try {
		const raw = localStorage.getItem(blockedDialogDismissKey(userId))
		if (!raw) return false
		const until = Number(raw)
		if (!Number.isFinite(until)) {
			localStorage.removeItem(blockedDialogDismissKey(userId))
			return false
		}
		if (Date.now() >= until) {
			localStorage.removeItem(blockedDialogDismissKey(userId))
			return false
		}
		return true
	} catch {
		return false
	}
}

function writeBlockedDialogDismissed(userId: string, dismissed: boolean) {
	if (typeof localStorage === "undefined") return
	try {
		const key = blockedDialogDismissKey(userId)
		if (dismissed) {
			localStorage.setItem(key, String(Date.now() + BLOCKED_DIALOG_DISMISS_MS))
		} else {
			localStorage.removeItem(key)
		}
	} catch {
		// localStorage may be blocked
	}
}

function warningUrgency(tier: number): WarningUrgency {
	if (tier <= 3) return "critical"
	if (tier <= 10) return "high"
	return "moderate"
}

function urgencyStyles(urgency: WarningUrgency) {
	if (urgency === "critical") {
		return {
			shell: "border-destructive/50 ring-destructive/20",
			header: "border-destructive/30 bg-destructive/10",
			iconWrap: "bg-destructive/15 text-destructive",
			badge: "text-destructive",
			countdown: "text-destructive",
			callout: "border-destructive/30 bg-destructive/5",
			calloutTitle: "text-destructive",
			calloutBody: "text-destructive/90",
		}
	}
	if (urgency === "high") {
		return {
			shell: "border-orange-500/50 ring-orange-500/15",
			header: "border-orange-500/30 bg-orange-500/10",
			iconWrap: "bg-orange-500/15 text-orange-600 dark:text-orange-400",
			badge: "text-orange-700 dark:text-orange-300",
			countdown: "text-orange-600 dark:text-orange-400",
			callout: "border-orange-500/30 bg-orange-500/5",
			calloutTitle: "text-orange-800 dark:text-orange-200",
			calloutBody: "text-orange-700/90 dark:text-orange-300/90",
		}
	}
	return {
		shell: "border-amber-500/50 ring-amber-500/15",
		header: "border-amber-500/30 bg-amber-500/10",
		iconWrap: "bg-amber-500/15 text-amber-600 dark:text-amber-400",
		badge: "text-amber-700 dark:text-amber-300",
		countdown: "text-amber-600 dark:text-amber-400",
		callout: "border-amber-500/30 bg-amber-500/5",
		calloutTitle: "text-amber-900 dark:text-amber-100",
		calloutBody: "text-amber-800/90 dark:text-amber-200/90",
	}
}

function showGovernmentIdSuppressedBanner(
	validation: NonNullable<UserProfile["governmentIdValidation"]>
): boolean {
	if (validation.blocked || validation.status === "expiring") return false
	const days = validation.daysRemaining
	return days !== null && days > 0 && days <= 30 && validation.warningTier === null
}

function governmentIdSuppressedBannerMessage(
	validation: NonNullable<UserProfile["governmentIdValidation"]>,
	expiryLabel: string
): string {
	return governmentIdExpiringBannerMessage(validation, expiryLabel)
}

function expiryBannerClassName(variant: "header" | "sidebar") {
	if (variant === "sidebar") {
		return "border-destructive/40 bg-destructive/10 text-destructive flex min-w-0 flex-wrap items-center gap-2 rounded-md border px-2.5 py-1.5 text-xs leading-snug font-medium sm:px-3 sm:py-2 sm:text-sm"
	}
	return "border-destructive/50 bg-destructive/15 text-destructive flex flex-wrap items-center justify-center gap-x-2 gap-y-1 border-b px-4 py-2.5 text-center text-sm font-medium"
}

export function GovernmentIdExpiryNotice({
	variant = "header",
	hideInlineBanner = false,
}: {
	variant?: "header" | "sidebar"
	hideInlineBanner?: boolean
}) {
	const profileQ = useAuthProfileMeQuery()
	const dismiss = useDismissGovernmentIdExpiryWarningMutation()
	const snooze = useSnoozeGovernmentIdExpiryWarningMutation()
	const profile = profileQ.data
	const validation = profile?.governmentIdValidation ?? null

	const [warningOpen, setWarningOpen] = React.useState(false)
	const [blockedOpen, setBlockedOpen] = React.useState(false)
	const wasBlockedRef = React.useRef<boolean | null>(null)

	const profileId = profile?.id
	const dismissBlockedDialog = React.useCallback(() => {
		setBlockedOpen(false)
		if (profileId) writeBlockedDialogDismissed(profileId, true)
	}, [profileId])

	const handleBlockedOpenChange = React.useCallback(
		(open: boolean) => {
			if (open) {
				setBlockedOpen(true)
				return
			}
			dismissBlockedDialog()
		},
		[dismissBlockedDialog]
	)

	React.useEffect(() => {
		if (!validation?.governmentIdExpiry || !profile?.id) {
			setWarningOpen(false)
			setBlockedOpen(false)
			wasBlockedRef.current = null
			return
		}
		const wasBlocked = wasBlockedRef.current
		wasBlockedRef.current = validation.blocked

		if (validation.blocked) {
			setWarningOpen(false)
			// Auto-open only on first blocked sighting this mount — not on every refetch.
			// Respect 24h dismiss so refresh does not re-pop the modal.
			if (wasBlocked !== true && !readBlockedDialogDismissed(profile.id)) {
				setBlockedOpen(true)
			}
			return
		}

		writeBlockedDialogDismissed(profile.id, false)
		if (validation.status === "expiring" && validation.warningTier !== null) {
			setBlockedOpen(false)
			setWarningOpen(true)
			return
		}
		setWarningOpen(false)
		setBlockedOpen(false)
	}, [validation, profile?.id])

	if (!profile || (profile.role !== "enp" && profile.role !== "client") || !validation) return null
	const datelessReview =
		validation.pendingReview || (validation.blocked && !validation.governmentIdExpiry)
	if (!validation.governmentIdExpiry && !datelessReview) return null

	const identityVerified = profile.identityStatus === "verified"

	const warningTier = validation.warningTier
	const urgency = warningTier !== null ? warningUrgency(warningTier) : "moderate"
	const styles = urgencyStyles(urgency)
	const expiryLabel = validation.governmentIdExpiry ?? ""
	const daysRemaining = validation.daysRemaining ?? warningTier
	const expiresToday = validation.expiresToday || validation.daysRemaining === 0
	const suppressedBanner = showGovernmentIdSuppressedBanner(validation)
	const graceBanner = validation.withinGrace && !validation.blocked
	const blockedBody =
		validation.blockReason ??
		"Your government-issued ID has expired. Complete identity verification again with your renewed ID."
	const needsKycAgain =
		profile.identityStatus === "unverified" ||
		profile.identityStatus === "rejected" ||
		profile.identityStatus === "expired"

	return (
		<>
			{!hideInlineBanner && datelessReview ? (
				<div role="alert" className={expiryBannerClassName(variant)}>
					<HugeiconsIcon
						icon={Alert02FreeIcons}
						className="size-3.5 shrink-0 sm:size-4"
						strokeWidth={2}
					/>
					<span>{blockedBody}</span>
					<Link href="/profile?focus=kyc" className="font-semibold underline underline-offset-2">
						Identity verification
					</Link>
				</div>
			) : !hideInlineBanner && validation.blocked ? (
				<div role="alert" className={expiryBannerClassName(variant)}>
					<HugeiconsIcon
						icon={Alert02FreeIcons}
						className="size-3.5 shrink-0 sm:size-4"
						strokeWidth={2}
					/>
					<span>{blockedBody}</span>
				</div>
			) : !hideInlineBanner && (expiresToday || graceBanner) ? (
				<div role="alert" className={expiryBannerClassName(variant)}>
					<HugeiconsIcon
						icon={Alert02FreeIcons}
						className="size-3.5 shrink-0 sm:size-4"
						strokeWidth={2}
					/>
					<span>{governmentIdSuppressedBannerMessage(validation, expiryLabel)}</span>
					<Link href="/profile?focus=kyc" className="font-semibold underline underline-offset-2">
						Identity verification
					</Link>
				</div>
			) : !hideInlineBanner && identityVerified && suppressedBanner ? (
				<div role="alert" className={expiryBannerClassName(variant)}>
					<HugeiconsIcon
						icon={Alert02FreeIcons}
						className="size-3.5 shrink-0 sm:size-4"
						strokeWidth={2}
					/>
					<span>{governmentIdSuppressedBannerMessage(validation, expiryLabel)}</span>
					<Link href="/profile?focus=kyc" className="font-semibold underline underline-offset-2">
						Identity verification
					</Link>
				</div>
			) : null}

			<AlertDialog
				open={warningOpen && warningTier !== null && identityVerified}
				onOpenChange={setWarningOpen}
			>
				<AlertDialogContent
					aria-labelledby="government-id-warning-title"
					aria-describedby="government-id-warning-desc"
					className={cn(
						"w-[calc(100vw-2rem)] !max-w-[34rem] gap-0 p-0 ring-2 sm:!max-w-[34rem]",
						styles.shell
					)}
				>
					<div className={cn("space-y-4 border-b px-5 py-5", styles.header)}>
						<div className="flex gap-3">
							<span
								className={cn(
									"ring-current/20 inline-flex size-10 shrink-0 items-center justify-center rounded-full ring-2",
									styles.iconWrap
								)}
								aria-hidden
							>
								<HugeiconsIcon icon={Alert02FreeIcons} className="size-5" strokeWidth={2} />
							</span>
							<div className="min-w-0 flex-1 space-y-1">
								<p
									className={cn(
										"text-[0.65rem] font-semibold uppercase tracking-wider",
										styles.badge
									)}
								>
									Government ID expiration
								</p>
								<div className="flex flex-wrap items-baseline gap-x-2">
									<span
										className={cn("text-3xl font-bold tabular-nums leading-none", styles.countdown)}
									>
										{warningTier ?? "—"}
									</span>
									<span className="text-foreground text-sm font-semibold">
										day{(warningTier ?? 0) === 1 ? "" : "s"} remaining
									</span>
								</div>
								<h2
									id="government-id-warning-title"
									className="text-foreground text-sm font-semibold"
								>
									Government ID expiring soon
								</h2>
								<p
									id="government-id-warning-desc"
									className="text-foreground/80 text-sm leading-relaxed"
								>
									Valid until <span className="font-semibold">{expiryLabel}</span>
									{daysRemaining !== null && daysRemaining !== warningTier ? (
										<> · ~{daysRemaining} calendar days left</>
									) : null}
									. Renew your physical ID before it expires, then complete identity verification
									again so we can capture the new expiration date.
								</p>
							</div>
						</div>

						<div className={cn("rounded-lg border px-4 py-3", styles.callout)}>
							<div className="flex gap-2.5">
								<HugeiconsIcon
									icon={AlertCircleFreeIcons}
									className={cn("mt-0.5 size-4 shrink-0", styles.badge)}
									strokeWidth={2}
									aria-hidden
								/>
								<div className="min-w-0 text-sm">
									<p className={cn("font-semibold", styles.calloutTitle)}>Before your ID expires</p>
									<ol
										className={cn(
											"ml-4 mt-1.5 list-decimal space-y-1 leading-relaxed",
											styles.calloutBody
										)}
									>
										<li>Renew your government-issued ID at the issuing agency.</li>
										<li>
											After renewal, complete HyperVerge identity verification with your new card.
										</li>
									</ol>
								</div>
							</div>
						</div>
					</div>

					<div className="space-y-3 px-5 py-4">
						<p className="text-muted-foreground text-xs leading-relaxed">
							Notarial participation and related actions are blocked once your saved ID expiration
							date passes until you verify again with a valid ID.
						</p>
						<div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
							<Link
								href="/profile?focus=kyc"
								className={cn(buttonVariants({ size: "default" }), "h-9 w-full sm:w-auto")}
								onClick={() => setWarningOpen(false)}
							>
								Identity verification
							</Link>
							<AlertDialogCancel
								disabled={snooze.isPending || dismiss.isPending}
								className="h-9 w-full sm:w-auto"
								variant="outline"
								onClick={event => {
									event.preventDefault()
									void snooze.mutateAsync().then(() => setWarningOpen(false))
								}}
							>
								{snooze.isPending ? "Saving…" : "Remind me later"}
							</AlertDialogCancel>
							<AlertDialogAction
								disabled={dismiss.isPending || snooze.isPending || warningTier === null}
								variant="ghost"
								className="text-muted-foreground hover:text-foreground h-9 w-full px-3 sm:w-auto"
								onClick={event => {
									event.preventDefault()
									if (warningTier === null) return
									void dismiss
										.mutateAsync({ warningDay: warningTier })
										.then(() => setWarningOpen(false))
								}}
							>
								{dismiss.isPending ? "Saving…" : "Dismiss for now"}
							</AlertDialogAction>
						</div>
						<p className="text-muted-foreground text-[0.65rem] leading-snug">
							Remind me later hides this notice for 24 hours. Dismiss for now hides it until the
							next warning milestone (or until your ID expiration date changes after a new
							verification).
						</p>
					</div>
				</AlertDialogContent>
			</AlertDialog>

			<AlertDialog open={blockedOpen} onOpenChange={handleBlockedOpenChange}>
				<AlertDialogContent
					aria-labelledby="government-id-blocked-title"
					aria-describedby="government-id-blocked-desc"
					className="ring-destructive/25 w-[calc(100vw-2rem)] !max-w-[34rem] gap-0 p-0 ring-2 sm:!max-w-[34rem]"
				>
					<div className="border-destructive/30 bg-destructive/10 space-y-4 border-b px-5 py-5">
						<div className="flex gap-3">
							<span
								className="bg-destructive/15 text-destructive ring-destructive/25 inline-flex size-10 shrink-0 items-center justify-center rounded-full ring-2"
								aria-hidden
							>
								<HugeiconsIcon icon={Alert02FreeIcons} className="size-5" strokeWidth={2} />
							</span>
							<div className="min-w-0 flex-1 space-y-1">
								<p className="text-destructive text-[0.65rem] font-semibold uppercase tracking-wider">
									{needsKycAgain
										? "Identity verification required"
										: "Notarial participation blocked"}
								</p>
								<h2
									id="government-id-blocked-title"
									className="text-destructive text-base font-bold"
								>
									Government ID expired
								</h2>
								<p
									id="government-id-blocked-desc"
									className="text-foreground/85 text-sm leading-relaxed"
								>
									{blockedBody}
								</p>
							</div>
						</div>
						<div className="border-destructive/30 bg-destructive/5 rounded-lg border px-4 py-3 text-sm">
							<p className="text-destructive font-semibold">Complete verification again</p>
							<p className="text-destructive/90 mt-1 leading-relaxed">
								Use your renewed government-issued ID in identity verification. Your new expiration
								date will be saved automatically. Meetings, appointments, and notarial actions stay
								unavailable until verification succeeds.
							</p>
						</div>
					</div>

					<div className="flex flex-col gap-2 px-5 py-4 sm:flex-row sm:items-center">
						<Link
							href="/profile?focus=kyc"
							className={cn(buttonVariants({ size: "default" }), "h-9 w-full sm:w-auto")}
							onClick={dismissBlockedDialog}
						>
							{needsKycAgain ? "Start identity verification" : "Go to profile"}
						</Link>
						<AlertDialogCancel
							className="h-9 w-full sm:w-auto"
							variant="outline"
							onClick={event => {
								event.preventDefault()
								dismissBlockedDialog()
							}}
						>
							Dismiss
						</AlertDialogCancel>
					</div>
					<p className="text-muted-foreground px-5 pb-4 text-[0.65rem] leading-snug">
						Dismiss hides this notice for 24 hours. The header banner stays until you complete
						identity verification with a renewed ID.
					</p>
				</AlertDialogContent>
			</AlertDialog>
		</>
	)
}
