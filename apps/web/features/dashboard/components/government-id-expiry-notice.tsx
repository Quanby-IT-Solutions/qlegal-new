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

const WARNING_THRESHOLD_DAYS = 10

function urgencyStyles(daysRemaining: number | null) {
	if (daysRemaining !== null && daysRemaining <= 3) {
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

export function GovernmentIdExpiryNotice() {
	const profileQ = useAuthProfileMeQuery()
	const dismiss = useDismissGovernmentIdExpiryWarningMutation()
	const snooze = useSnoozeGovernmentIdExpiryWarningMutation()
	const profile = profileQ.data
	const validation = profile?.governmentIdValidation ?? null

	const [warningOpen, setWarningOpen] = React.useState(false)
	const [blockedOpen, setBlockedOpen] = React.useState(false)

	React.useEffect(() => {
		if (!validation?.governmentIdExpiry) {
			setWarningOpen(false)
			setBlockedOpen(false)
			return
		}
		if (validation.blocked) {
			setWarningOpen(false)
			setBlockedOpen(true)
			return
		}
		if (validation.status === "expiring" && validation.warningTier !== null) {
			setBlockedOpen(false)
			setWarningOpen(true)
			return
		}
		setWarningOpen(false)
		setBlockedOpen(false)
	}, [validation])

	if (!profile || (profile.role !== "enp" && profile.role !== "client")) return null
	if (!validation?.governmentIdExpiry) return null

	const warningTier = validation.warningTier
	const daysRemaining = validation.daysRemaining ?? warningTier
	const styles = urgencyStyles(daysRemaining)
	const expiryLabel = validation.governmentIdExpiry
	const blockedBody =
		validation.blockReason ??
		"Your government-issued ID has expired. Complete identity verification again with your renewed ID."
	const needsKycAgain =
		profile.identityStatus === "unverified" ||
		profile.identityStatus === "rejected" ||
		profile.identityStatus === "expired"

	return (
		<>
			{validation.blocked ? (
				<div
					role="alert"
					className="border-destructive/50 bg-destructive/15 text-destructive flex items-center justify-center gap-2 border-b px-4 py-2.5 text-center text-sm font-medium"
				>
					<HugeiconsIcon icon={Alert02FreeIcons} className="size-4 shrink-0" strokeWidth={2} />
					<span>{blockedBody}</span>
				</div>
			) : null}

			<AlertDialog open={warningOpen && warningTier !== null} onOpenChange={setWarningOpen}>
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
									"inline-flex size-10 shrink-0 items-center justify-center rounded-full ring-2 ring-current/20",
									styles.iconWrap
								)}
								aria-hidden
							>
								<HugeiconsIcon icon={Alert02FreeIcons} className="size-5" strokeWidth={2} />
							</span>
							<div className="min-w-0 flex-1 space-y-1">
								<p
									className={cn(
										"text-[0.65rem] font-semibold tracking-wider uppercase",
										styles.badge
									)}
								>
									Government ID expiration
								</p>
								<div className="flex flex-wrap items-baseline gap-x-2">
									<span
										className={cn("text-3xl leading-none font-bold tabular-nums", styles.countdown)}
									>
										{daysRemaining ?? "—"}
									</span>
									<span className="text-foreground text-sm font-semibold">
										day{(daysRemaining ?? 0) === 1 ? "" : "s"} remaining
									</span>
								</div>
								<h2
									id="government-id-warning-title"
									className="text-foreground text-sm font-semibold"
								>
									Government ID expiring within {WARNING_THRESHOLD_DAYS} days
								</h2>
								<p
									id="government-id-warning-desc"
									className="text-foreground/80 text-sm leading-relaxed"
								>
									Your ID is valid until <span className="font-semibold">{expiryLabel}</span>. Renew
									your physical ID before it expires, then complete identity verification again so
									we can capture the new expiration date.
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
											"mt-1.5 ml-4 list-decimal space-y-1 leading-relaxed",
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
									void snooze.mutateAsync({}).then(() => setWarningOpen(false))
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
							Remind me later hides this notice for 24 hours. Dismiss for now hides it until your ID
							expiration date changes after a new verification.
						</p>
					</div>
				</AlertDialogContent>
			</AlertDialog>

			<AlertDialog open={blockedOpen} onOpenChange={setBlockedOpen}>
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
								<p className="text-destructive text-[0.65rem] font-semibold tracking-wider uppercase">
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
							<p className="text-destructive font-semibold">Complete HyperVerge KYC again</p>
							<p className="text-destructive/90 mt-1 leading-relaxed">
								Use your renewed government-issued ID in identity verification. Your new expiration
								date will be saved automatically. Meetings, appointments, and notarial actions stay
								unavailable until verification succeeds.
							</p>
						</div>
					</div>

					<div className="px-5 py-4">
						<Link
							href="/profile?focus=kyc"
							className={cn(buttonVariants({ size: "default" }), "h-9 w-full sm:w-auto")}
							onClick={() => setBlockedOpen(false)}
						>
							{needsKycAgain ? "Start identity verification" : "Go to profile"}
						</Link>
					</div>
				</AlertDialogContent>
			</AlertDialog>
		</>
	)
}
