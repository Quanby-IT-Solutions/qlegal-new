"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"
import { InformationCircleIcon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import { TOKEN_PHP_PER_TOKEN } from "@repo/contracts"

import { PaymentSettlementHint } from "@/core/components/payment-settlement-hint"
import { Alert, AlertDescription, AlertTitle } from "@/core/components/ui/alert"
import { Button, buttonVariants } from "@/core/components/ui/button"
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/core/components/ui/card"
import { useAutoSinglePaymentLink } from "@/core/hooks/use-auto-tlpe-payment-link"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { cn } from "@/core/lib/utils"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"
import { profilePath } from "@/features/profile/lib/profile-routes"
import { subscribeQlegalEvent } from "@/services/ws/ws-client"
import {
	useApplyCommissionHearingPaymentWithTokensMutation,
	useCommissionHearingPaymentStatusQuery,
	useCreateCommissionHearingPaymentMutation,
} from "@/features/commission-hearing/api/commission-hearing.hooks"

function formatFeePhp(amount: number): string {
	return `₱${amount.toLocaleString("en-PH")}`
}

function qrImageUrl(payload: string): string {
	return `https://quickchart.io/qr?text=${encodeURIComponent(payload)}&size=240&margin=2&ecLevel=M`
}

function HearingQrImage({ payload }: { payload: string }) {
	const [failed, setFailed] = React.useState(false)
	if (failed) return null
	return (
		// eslint-disable-next-line @next/next/no-img-element -- external QR render service
		<img
			src={qrImageUrl(payload)}
			alt="QRPH payment QR code"
			width={240}
			height={240}
			className="mx-auto rounded-md border bg-white p-2"
			onError={() => setFailed(true)}
		/>
	)
}

export function CommissionHearingPaymentPanel({
	hearingRoomId,
	hearingStatus,
}: {
	hearingRoomId: string
	hearingStatus?: string | null
}) {
	const profileQ = useAuthProfileMeQuery()
	const role = profileQ.data?.role
	const statusQ = useCommissionHearingPaymentStatusQuery(hearingRoomId)
	const createPayment = useCreateCommissionHearingPaymentMutation(hearingRoomId)
	const payWithTokens = useApplyCommissionHearingPaymentWithTokensMutation(hearingRoomId)

	const status = statusQ.data
	const required = status?.required ?? false
	const paid = status?.paid ?? !required
	const amountPhp = status?.amountPhp ?? 50
	const hitpayAvailable = hearingStatus === "in_session"

	const tokensRequired =
		typeof status?.tokensRequired === "number"
			? status.tokensRequired
			: amountPhp > 0
				? Math.ceil(amountPhp / TOKEN_PHP_PER_TOKEN)
				: 0
	const tokensAvailable =
		typeof status?.tokensAvailable === "number" ? status.tokensAvailable : 0
	const hasEnoughTokens = tokensAvailable >= tokensRequired && tokensRequired > 0
	const tokenBusy = payWithTokens.isPending

	const { paymentUrl, linkReady, preparing, checkoutError } = useAutoSinglePaymentLink({
		enabled: required && !paid && hitpayAvailable,
		paymentStatus: status,
		createPayment,
	})

	React.useEffect(() => {
		const off = subscribeQlegalEvent("commission-hearing:payment-updated", event => {
			if (event.hearingRoomId !== hearingRoomId) return
			void statusQ.refetch()
		})
		return () => off()
	}, [hearingRoomId, statusQ])

	function handlePayWithTokens() {
		if (tokenBusy || !hasEnoughTokens) return
		payWithTokens.mutate(undefined, {
			onSuccess: () => {
				toast.success("Hearing fee paid with tokens")
			},
			onError: err => {
				toast.error(getOrpcMutationErrorMessage(err, "Could not pay with tokens"))
			},
		})
	}

	if (statusQ.isLoading) {
		return <p className="text-muted-foreground text-sm">Loading payment status...</p>
	}

	if (statusQ.isError) {
		return (
			<p className="text-destructive text-sm" role="alert">
				Could not load payment status.
			</p>
		)
	}

	if (!required) return null

	const tokensProfileHref =
		role === "client" || role === "enp"
			? (profilePath(role, { focus: "tokens" }) as Route)
			: null

	return (
		<Card className="border-primary/25 shadow-sm" id="commission-hearing-payment-panel">
			<CardHeader>
				<CardTitle className="text-base">Commission hearing fee</CardTitle>
				<CardDescription className="text-sm leading-relaxed">
					{paid
						? "Payment received. You can join the commission hearing."
						: "Pay the flat hearing session fee before entering the meeting room."}
				</CardDescription>
			</CardHeader>
			<CardContent className="flex flex-col gap-4">
				<p className="text-center text-2xl font-semibold tabular-nums">{formatFeePhp(amountPhp)}</p>

				{paid ? (
					<div className="space-y-2">
						<p className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-center text-sm font-medium text-emerald-700">
							Payment complete
						</p>
						<PaymentSettlementHint
							settlementStatus={status?.settlementStatus}
							settlementDueAt={status?.settlementDueAt}
							settledAt={status?.settledAt}
						/>
					</div>
				) : (
					<>
						<Alert className="border-sky-200 bg-sky-50/80 dark:border-sky-900 dark:bg-sky-950/30">
							<HugeiconsIcon
								icon={InformationCircleIcon}
								strokeWidth={2}
								className="text-sky-600"
							/>
							<AlertTitle className="text-sky-900 dark:text-sky-100">Pay with tokens</AlertTitle>
							<AlertDescription className="space-y-3">
								<p className="text-muted-foreground text-left text-sm leading-relaxed">
									This fee needs{" "}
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
										disabled={tokenBusy}
									>
										{tokenBusy ? "Paying…" : "Pay with tokens"}
									</Button>
								) : (
									<div className="space-y-2">
										<p className="text-amber-800 dark:text-amber-200 text-left text-xs leading-relaxed">
											You need{" "}
											{(tokensRequired - tokensAvailable).toLocaleString("en-PH")} more token
											{tokensRequired - tokensAvailable === 1 ? "" : "s"} before you can pay.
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

						{hitpayAvailable ? (
							<>
								{preparing ? (
									<p className="text-muted-foreground text-center text-xs">Preparing checkout…</p>
								) : null}

								{checkoutError ? (
									<p className="text-destructive text-center text-xs" role="alert">
										{checkoutError}
									</p>
								) : null}

								{linkReady && paymentUrl ? (
									<div className="flex flex-col items-center gap-2">
										<HearingQrImage payload={paymentUrl} />
										{paymentUrl.startsWith("http") ? (
											<a
												href={paymentUrl}
												target="_blank"
												rel="noopener noreferrer"
												className="text-primary text-center text-xs underline"
											>
												Checkout
											</a>
										) : null}
									</div>
								) : null}

								{linkReady ? (
									<p className="text-muted-foreground text-center text-xs">
										Already paid via your bank? This page checks every few seconds and will update
										once HitPay confirms.
									</p>
								) : null}
							</>
						) : (
							<p className="text-muted-foreground text-center text-xs leading-relaxed">
								QR / bank checkout opens when the hearing is in session. You can pay with tokens
								now.
							</p>
						)}
					</>
				)}
			</CardContent>
		</Card>
	)
}
