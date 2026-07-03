"use client"

import * as React from "react"

import { PaymentSettlementHint } from "@/core/components/payment-settlement-hint"
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/core/components/ui/card"
import { useAutoSinglePaymentLink } from "@/core/hooks/use-auto-tlpe-payment-link"
import { subscribeQlegalEvent } from "@/services/ws/ws-client"
import {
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

export function CommissionHearingPaymentPanel({ hearingRoomId }: { hearingRoomId: string }) {
	const statusQ = useCommissionHearingPaymentStatusQuery(hearingRoomId)
	const createPayment = useCreateCommissionHearingPaymentMutation(hearingRoomId)

	const status = statusQ.data
	const required = status?.required ?? false
	const paid = status?.paid ?? !required
	const amountPhp = status?.amountPhp ?? 50

	const { paymentUrl, linkReady, preparing, checkoutError } = useAutoSinglePaymentLink({
		enabled: required && !paid,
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
								Already paid via your bank? This page checks every few seconds and will update once
								HitPay confirms.
							</p>
						) : null}
					</>
				)}
			</CardContent>
		</Card>
	)
}
