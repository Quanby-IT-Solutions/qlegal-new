"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"
import { CheckmarkCircle02Icon, InformationCircleIcon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import type { BookingQuotePaymentStatus } from "@repo/contracts"
import { TOKEN_PHP_PER_TOKEN } from "@repo/contracts"

import { Alert, AlertDescription, AlertTitle } from "@/core/components/ui/alert"
import { Button, buttonVariants } from "@/core/components/ui/button"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { cn } from "@/core/lib/utils"
import { useBookingQuotePaymentStatusQuery } from "@/features/appointments/api/appointments.hooks"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"
import { profilePath } from "@/features/profile/lib/profile-routes"
import { useApplyTokenCreditToQuoteMutation } from "@/features/tokens/api/tokens.hooks"
import { subscribeQlegalEvent } from "@/services/ws/ws-client"

interface BookingQuotePaymentPanelProps {
	appointmentId: string
	enabled?: boolean
	onPaid?: () => void
}

export function BookingQuotePaymentPanel({
	appointmentId,
	enabled = true,
	onPaid,
}: BookingQuotePaymentPanelProps) {
	const profileQ = useAuthProfileMeQuery()
	const role = profileQ.data?.role
	const statusQ = useBookingQuotePaymentStatusQuery(appointmentId, { enabled })
	const payWithTokens = useApplyTokenCreditToQuoteMutation()

	const status = statusQ.data as BookingQuotePaymentStatus | undefined
	const paid = status?.paid ?? false

	React.useEffect(() => {
		if (!enabled || paid) return
		return subscribeQlegalEvent("appointments:payment-updated", payload => {
			if (payload.appointmentId !== appointmentId) return
			void statusQ.refetch()
		})
	}, [appointmentId, enabled, paid, statusQ])

	React.useEffect(() => {
		if (!enabled || paid) return
		return subscribeQlegalEvent("tokens:balance-updated", () => {
			void statusQ.refetch()
		})
	}, [enabled, paid, statusQ])

	if (statusQ.isLoading && !status) {
		return <p className="text-muted-foreground text-sm">Loading quote…</p>
	}
	if (statusQ.isError) {
		return (
			<p className="text-destructive text-sm" role="alert">
				{getOrpcMutationErrorMessage(statusQ.error, "Could not load payment status.")}
			</p>
		)
	}

	const amountDuePhp =
		typeof status?.amountDuePhp === "number" ? status.amountDuePhp : (status?.totalFeePhp ?? 0)
	const tokensRequired =
		typeof status?.tokensRequired === "number"
			? status.tokensRequired
			: amountDuePhp > 0
				? Math.ceil(amountDuePhp / TOKEN_PHP_PER_TOKEN)
				: 0
	const tokensAvailable =
		typeof status?.tokensAvailable === "number"
			? status.tokensAvailable
			: Math.max(0, Math.floor(Number(status?.reusableTokenCreditTokens ?? 0)))
	const hasEnoughTokens = tokensAvailable >= tokensRequired && tokensRequired > 0
	const busy = payWithTokens.isPending

	function handlePayWithTokens() {
		if (busy || !hasEnoughTokens) return
		payWithTokens.mutate(appointmentId, {
			onSuccess: result => {
				if (result?.fullyCovered || result?.remainingDuePhp === 0) {
					toast.success("Paid with tokens — your booking is confirmed")
					onPaid?.()
				} else {
					toast.error("Payment did not fully cover this quote. Buy more tokens on Profile.")
				}
			},
			onError: err => {
				toast.error(getOrpcMutationErrorMessage(err, "Could not pay with tokens"))
			},
		})
	}

	if (paid) {
		return (
			<div className="space-y-3">
				<Alert className="border-emerald-200 bg-emerald-50/80 dark:border-emerald-900 dark:bg-emerald-950/30">
					<HugeiconsIcon
						icon={CheckmarkCircle02Icon}
						strokeWidth={2}
						className="text-emerald-600 dark:text-emerald-400"
					/>
					<AlertTitle className="text-emerald-800 dark:text-emerald-200">
						Paid with tokens
					</AlertTitle>
					<AlertDescription>
						<p className="text-muted-foreground text-left text-xs leading-relaxed">
							Your appointment is confirmed.
						</p>
					</AlertDescription>
				</Alert>
			</div>
		)
	}

	const tokensProfileHref =
		role === "client" || role === "enp"
			? (profilePath(role, { focus: "tokens" }) as Route)
			: null

	return (
		<div className="space-y-3">
			<Alert className="border-sky-200 bg-sky-50/80 dark:border-sky-900 dark:bg-sky-950/30">
				<HugeiconsIcon icon={InformationCircleIcon} strokeWidth={2} className="text-sky-600" />
				<AlertTitle className="text-sky-900 dark:text-sky-100">Pay with tokens</AlertTitle>
				<AlertDescription className="space-y-3">
					<p className="text-muted-foreground text-left text-sm leading-relaxed">
						This quote needs{" "}
						<span className="text-foreground font-semibold tabular-nums">
							{tokensRequired.toLocaleString("en-PH")} token
							{tokensRequired === 1 ? "" : "s"}
						</span>
						. You have{" "}
						<span className="text-foreground font-semibold tabular-nums">
							{tokensAvailable.toLocaleString("en-PH")}
						</span>{" "}
						available.
					</p>
					{hasEnoughTokens ? (
						<Button
							type="button"
							size="sm"
							className="w-full sm:w-auto"
							onClick={handlePayWithTokens}
							disabled={busy}
						>
							{busy ? "Paying…" : "Pay with tokens"}
						</Button>
					) : (
						<div className="space-y-2">
							<p className="text-amber-800 dark:text-amber-200 text-left text-xs leading-relaxed">
								You need{" "}
								{(tokensRequired - tokensAvailable).toLocaleString("en-PH")} more token
								{tokensRequired - tokensAvailable === 1 ? "" : "s"} before you can confirm.
							</p>
							<div className="flex flex-wrap gap-2">
								<Button type="button" size="sm" disabled>
									Pay with tokens
								</Button>
								{tokensProfileHref ? (
									<Link
										href={tokensProfileHref}
										className={cn(buttonVariants({ size: "sm", variant: "outline" }))}
									>
										Buy tokens on Profile
									</Link>
								) : null}
							</div>
						</div>
					)}
				</AlertDescription>
			</Alert>
		</div>
	)
}
