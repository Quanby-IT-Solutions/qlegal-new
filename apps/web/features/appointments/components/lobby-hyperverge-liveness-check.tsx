"use client"

import * as React from "react"
import { toast } from "sonner"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/core/components/ui/card"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { cn } from "@/core/lib/utils"
import {
	useSessionLivenessStatusQuery,
	useStartHostedLivenessMutation,
} from "@/features/appointments/api/session-liveness.hooks"
import { mapHypervergeWorkflowFlagsForUser } from "@/features/kyc/lib/map-hyperverge-workflow-flag-for-user"

interface LivenessDecision {
	isLive: boolean
	actionPassed: boolean
	isApproved: boolean
	message: string
	qualityIssues: string[]
	liveFaceValue: "yes" | "no" | "unknown"
	summaryAction: "pass" | "fail" | "unknown"
}

interface SessionLivenessStatus {
	isVerified?: boolean
	verifiedAt?: string | null
	transactionId?: string | null
	decision?: LivenessDecision | null
}

interface LobbyHypervergeLivenessCheckProps {
	appointmentId: string
	guestInviteToken?: string | null
	/**
	 * Logged-in invitees from Transactions have no `?guest=` token. Still treat them as
	 * session guests for copy (backend uses appointment-scoped liveness via invite row).
	 */
	asGuestInvitee?: boolean
	returnShell?: "site" | "admin"
	returnPath?: string
	/** When true, parent enables "Enter encrypted meeting". */
	onVerifiedChange: (verified: boolean) => void
	className?: string
	/** Denser card for bento / side-by-side gates. */
	compact?: boolean
	title?: string
	compactDescription?: string
	description?: string
	verifiedMessage?: string
}

function decisionBadgeLabel(decision: LivenessDecision | null | undefined, isVerified: boolean) {
	if (decision?.isApproved === true || isVerified) return "Complete"
	if (decision?.isApproved === false) return "Not approved"
	return "Required"
}

function liveFaceLabel(value: LivenessDecision["liveFaceValue"]) {
	if (value === "yes") return "Live face detected"
	if (value === "no") return "No live face detected"
	return "Live face: unknown"
}

function LivenessDecisionFlags({
	decision,
	compact,
}: {
	decision: LivenessDecision
	compact: boolean
}) {
	const approved = decision.isApproved
	const textSize = compact ? "text-xs" : "text-sm"
	const flags = mapHypervergeWorkflowFlagsForUser(decision.qualityIssues ?? [])
	const onlyEmptyFlagsMessage =
		approved && flags.length === 1 && flags[0]!.toLowerCase().includes("no flags were found")

	// Fail: show workflow flags (or message fallback). Pass: only the Flags empty-state.
	const showMessage =
		!approved &&
		Boolean(decision.message?.trim()) &&
		!flags.some(flag => flag.toLowerCase() === decision.message.trim().toLowerCase())

	const showLiveFace = !approved && !onlyEmptyFlagsMessage

	return (
		<div
			className={cn(
				"space-y-2 rounded-lg border px-3 py-2",
				approved
					? "border-emerald-200 bg-emerald-50/80 dark:border-emerald-900/50 dark:bg-emerald-950/30"
					: "border-destructive/30 bg-destructive/5"
			)}
			role="status"
			aria-live="polite"
		>
			<span className={cn("font-medium", textSize)}>HyperVerge result</span>
			{showMessage ? (
				<p className={cn(textSize, "text-destructive leading-snug break-words")}>
					{decision.message}
				</p>
			) : null}
			<div className="space-y-1">
				<p className={cn("text-muted-foreground font-medium", textSize)}>What to fix</p>
				{flags.length > 0 ? (
					<ul className={cn("list-disc space-y-0.5 pl-4", textSize)}>
						{flags.map(issue => (
							<li
								key={issue}
								className={cn(
									"break-words",
									approved ? "text-emerald-800 dark:text-emerald-200" : "text-destructive"
								)}
							>
								{issue}
							</li>
						))}
					</ul>
				) : (
					<p className={cn("text-muted-foreground leading-snug", textSize)}>
						{approved
							? "Nothing suspicious was detected. Hence, no flags were found."
							: "No flags returned for this attempt."}
					</p>
				)}
			</div>
			{showLiveFace ? (
				<p className={cn("text-muted-foreground", textSize)}>
					{liveFaceLabel(decision.liveFaceValue)}
				</p>
			) : null}
		</div>
	)
}

export function LobbyHypervergeLivenessCheck({
	appointmentId,
	guestInviteToken,
	asGuestInvitee = false,
	returnShell = "site",
	returnPath,
	onVerifiedChange,
	className,
	compact = false,
	title,
	compactDescription,
	description,
	verifiedMessage,
}: LobbyHypervergeLivenessCheckProps) {
	const isGuest = Boolean(guestInviteToken?.trim()) || asGuestInvitee
	const resolvedTitle = title ?? (isGuest ? "Session liveness" : "Today's liveness")
	const resolvedCompactDescription =
		compactDescription ??
		(isGuest
			? "Quick selfie check to confirm you are the guest invite account holder."
			: "Once-per-day selfie check (Asia/Manila). Complete on Profile or here.")
	const resolvedDescription =
		description ??
		(isGuest
			? "Complete a quick selfie liveness check so we can confirm you are the guest invite account holder before the encrypted meeting opens."
			: "Complete today's HyperVerge selfie check once per calendar day (Asia/Manila). REN lobby and IEN presence reuse this daily pass — you do not need a new run per appointment.")
	const statusQ = useSessionLivenessStatusQuery(appointmentId, guestInviteToken)
	const startMut = useStartHostedLivenessMutation()
	const [lastError, setLastError] = React.useState<string | null>(null)

	const statusData = statusQ.data as SessionLivenessStatus | undefined
	const isVerified = statusData?.isVerified === true
	const decision = statusData?.decision ?? null
	const busy = startMut.isPending || statusQ.isFetching

	React.useEffect(() => {
		onVerifiedChange(isVerified)
	}, [isVerified, onVerifiedChange])

	async function runHostedLiveness() {
		setLastError(null)
		try {
			const startMutate = startMut.mutateAsync as unknown as (vars: {
				appointmentId: string
				returnShell?: "site" | "admin"
				returnPath?: string
				guestInviteToken?: string
			}) => Promise<{
				redirectUrl?: string | null
				alreadyVerified?: boolean
			}>
			const result = await startMutate({
				appointmentId,
				returnShell,
				...(returnPath ? { returnPath } : {}),
				...(guestInviteToken ? { guestInviteToken } : {}),
			})
			if (result.alreadyVerified) {
				toast.success(isGuest ? "Identity check complete" : "Today's liveness check is complete")
				await statusQ.refetch()
				onVerifiedChange(true)
				return
			}
			if (!result.redirectUrl) {
				throw new Error("No redirect URL returned from HyperVerge")
			}
			toast.success("Opening HyperVerge liveness…")
			globalThis.location.href = result.redirectUrl
		} catch (e) {
			const msg = getOrpcMutationErrorMessage(
				e,
				isGuest
					? "Could not start liveness verification. Complete government ID verification first if prompted."
					: "Could not start today's liveness check. Complete Profile identity verification first if prompted."
			)
			setLastError(msg)
			toast.error(msg)
		}
	}

	return (
		<Card className={cn("flex h-full flex-col shadow-xs", className)}>
			<CardHeader className={compact ? "gap-1 px-3 py-3 pb-2" : undefined}>
				<CardTitle className={compact ? "text-sm" : "text-base"}>{resolvedTitle}</CardTitle>
				<CardDescription className={compact ? "text-xs leading-snug" : undefined}>
					{compact ? resolvedCompactDescription : resolvedDescription}
				</CardDescription>
			</CardHeader>
			<CardContent className={cn("space-y-3", compact && "mt-auto space-y-2 px-3 pt-0 pb-3")}>
				<div className="flex flex-wrap items-center gap-2">
					<span className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
						Liveness
					</span>
					<Badge
						variant={
							statusQ.isLoading
								? "outline"
								: decision?.isApproved === false
									? "destructive"
									: "outline"
						}
					>
						{statusQ.isLoading ? "Checking…" : decisionBadgeLabel(decision, isVerified)}
					</Badge>
				</div>
				{decision ? <LivenessDecisionFlags decision={decision} compact={compact} /> : null}
				<div className="flex flex-wrap gap-2">
					<Button type="button" size="sm" disabled={busy} onClick={() => void runHostedLiveness()}>
						{busy
							? "Starting…"
							: isVerified
								? isGuest
									? "Re-run liveness check"
									: "Re-run today's check"
								: decision?.isApproved === false
									? isGuest
										? "Try liveness check again"
										: "Try today's check again"
									: isGuest
										? "Run liveness check"
										: "Run today's liveness"}
					</Button>
				</div>
				{isVerified ? (
					<p
						className={cn(
							"text-emerald-600 dark:text-emerald-400",
							compact ? "text-xs" : "text-sm"
						)}
					>
						{verifiedMessage ??
							(compact ? "Confirm location next." : "Confirm your location below to continue.")}
					</p>
				) : null}
				{lastError ? <p className="text-destructive text-sm break-words">{lastError}</p> : null}
			</CardContent>
		</Card>
	)
}
